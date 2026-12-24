import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import About from './components/About';
import { HistoryPanel, LightingPanel } from './components/Panels';
import { analyzeImage, scoreAgainstGroundTruth } from './lib/analyze';
import { COLOUR_NAMES, PALETTE, rgbToCss } from './lib/color';
import { loadHistory, resetHistory, saveHistory } from './lib/history';
import { getSampleScenes } from './lib/scenes';
import type { ColourName, InspectionRecord, PixelImage } from './lib/types';

type Tab = 'inspect' | 'lighting' | 'history' | 'about';
type ViewMode = 'overlay' | 'original' | 'mask';

interface UploadState {
  image: PixelImage;
  name: string;
  note: string;
}

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const MAX_DIMENSION = 800;

export default function App() {
  const scenes = useMemo(() => getSampleScenes(), []);
  const [tab, setTab] = useState<Tab>('inspect');
  const [sceneId, setSceneId] = useState(scenes[0].id);
  const [upload, setUpload] = useState<UploadState | null>(null);
  const [uploadError, setUploadError] = useState('');
  const [targetColour, setTargetColour] = useState<ColourName>('amber');
  const [passGate, setPassGate] = useState(0.85);
  const [viewMode, setViewMode] = useState<ViewMode>('overlay');
  const [history, setHistory] = useState<InspectionRecord[]>(() => loadHistory());
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const scene = scenes.find((s) => s.id === sceneId) ?? scenes[0];
  const activeImage = upload?.image ?? scene.image;
  const result = useMemo(
    () => analyzeImage(activeImage, targetColour),
    [activeImage, targetColour],
  );
  const score = useMemo(
    () => (upload ? null : scoreAgainstGroundTruth(scene, result)),
    [upload, scene, result],
  );
  const verdict = result.purity >= passGate ? 'PASS' : 'FAIL';

  const logInspection = useCallback(
    (source: string, purity: number, objectCount: number, processingMs: number) => {
      const record: InspectionRecord = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        timestamp: new Date().toISOString(),
        source,
        objectCount,
        purity,
        passGate,
        verdict: purity >= passGate ? 'PASS' : 'FAIL',
        processingMs,
      };
      setHistory((prev) => {
        const next = [record, ...prev].slice(0, 100);
        saveHistory(next);
        return next;
      });
    },
    [passGate],
  );

  const selectScene = (id: string) => {
    const next = scenes.find((s) => s.id === id) ?? scenes[0];
    setSceneId(id);
    setUpload(null);
    setUploadError('');
    const r = analyzeImage(next.image, targetColour);
    logInspection(`Sample · ${next.name}`, r.purity, r.objects.length, r.processingMs);
  };

  const handleFile = async (file: File) => {
    setUploadError('');
    if (!file.type.startsWith('image/')) {
      setUploadError(`"${file.name}" is not an image file. Please choose a PNG, JPEG or WebP image.`);
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError(`"${file.name}" is ${(file.size / 1024 / 1024).toFixed(1)} MB; the limit is 8 MB.`);
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
      const width = Math.round(bitmap.width * scale);
      const height = Math.round(bitmap.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas is not available in this browser.');
      ctx.drawImage(bitmap, 0, 0, width, height);
      const imageData = ctx.getImageData(0, 0, width, height);
      const image: PixelImage = { width, height, data: imageData.data };
      const note =
        scale < 1
          ? `Downscaled from ${bitmap.width}×${bitmap.height} to ${width}×${height} for analysis performance.`
          : `Analysed at original size ${width}×${height}.`;
      setUpload({ image, name: file.name, note });
      const r = analyzeImage(image, targetColour);
      logInspection(`Upload · ${file.name}`, r.purity, r.objects.length, r.processingMs);
    } catch {
      setUploadError('That image could not be read. Please try a different file.');
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || tab !== 'inspect') return;
    canvas.width = activeImage.width;
    canvas.height = activeImage.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (viewMode === 'mask') {
      const maskData = ctx.createImageData(activeImage.width, activeImage.height);
      for (let p = 0; p < result.mask.length; p++) {
        const v = result.mask[p] === 1 ? 255 : 30;
        maskData.data[p * 4] = v;
        maskData.data[p * 4 + 1] = v;
        maskData.data[p * 4 + 2] = v;
        maskData.data[p * 4 + 3] = 255;
      }
      ctx.putImageData(maskData, 0, 0);
    } else {
      const imageData = new ImageData(
        new Uint8ClampedArray(activeImage.data),
        activeImage.width,
        activeImage.height,
      );
      ctx.putImageData(imageData, 0, 0);
    }
    if (viewMode === 'overlay') {
      ctx.lineWidth = 2;
      ctx.font = 'bold 13px system-ui, sans-serif';
      for (const object of result.objects) {
        ctx.strokeStyle = rgbToCss(PALETTE[object.colour]);
        ctx.strokeRect(object.bbox.x, object.bbox.y, object.bbox.width, object.bbox.height);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        const label = String(object.id);
        ctx.fillRect(object.bbox.x, Math.max(0, object.bbox.y - 17), 22, 17);
        ctx.fillStyle = '#fff';
        ctx.fillText(label, object.bbox.x + 4, Math.max(13, object.bbox.y - 4));
      }
    }
  }, [activeImage, result, viewMode, tab]);

  return (
    <div className="app">
      <header>
        <div>
          <h1>Computer Vision Inspection Demo</h1>
          <p className="subtitle">
            Material classification by colour, size, shape and purity — a browser recreation of a
            Raspberry Pi edge-inspection system. Generated demo data; no camera or client data.
          </p>
        </div>
        <span className={verdict === 'PASS' ? 'badge pass big' : 'badge fail big'}>{verdict}</span>
      </header>

      <nav className="tabs" aria-label="Sections">
        {(['inspect', 'lighting', 'history', 'about'] as Tab[]).map((t) => (
          <button key={t} type="button" className={tab === t ? 'tab active' : 'tab'}
            onClick={() => setTab(t)} aria-pressed={tab === t}>
            {t === 'inspect' ? 'Inspect' : t === 'lighting' ? 'Lighting test' : t === 'history' ? 'History' : 'About / Architecture'}
          </button>
        ))}
      </nav>

      {tab === 'inspect' && (
        <main className="layout">
          <section className="panel">
            <div className="scene-row" role="group" aria-label="Sample scenes">
              {scenes.map((s) => (
                <button key={s.id} type="button"
                  className={!upload && s.id === sceneId ? 'chip active' : 'chip'}
                  onClick={() => selectScene(s.id)}>
                  {s.name}
                </button>
              ))}
            </div>
            <p className="muted">{upload ? `Uploaded image: ${upload.name}. ${upload.note}` : scene.description}</p>

            <div
              className="canvas-wrap"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files[0];
                if (file) void handleFile(file);
              }}
            >
              <canvas ref={canvasRef} aria-label="Inspection image with detected object overlays" />
            </div>

            <div className="controls">
              <div className="segmented" role="group" aria-label="View mode">
                {(['overlay', 'original', 'mask'] as ViewMode[]).map((mode) => (
                  <button key={mode} type="button" className={viewMode === mode ? 'active' : ''}
                    onClick={() => setViewMode(mode)} aria-pressed={viewMode === mode}>
                    {mode === 'overlay' ? 'Overlays' : mode === 'original' ? 'Original' : 'Mask'}
                  </button>
                ))}
              </div>
              <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
                Upload image
              </button>
              <input ref={fileRef} type="file" accept="image/*" hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFile(file);
                  e.target.value = '';
                }} />
              <span className="muted">or drag &amp; drop an image onto the tray</span>
            </div>
            {uploadError && <p className="error" role="alert">{uploadError}</p>}

            <div className="pipeline" aria-label="Pipeline stages">
              {['Capture', 'Segment ΔE+Otsu', 'Label components', 'Classify HSV+LAB', 'Purity verdict', 'Log'].map(
                (stage, i, arr) => (
                  <span key={stage}>{stage}{i < arr.length - 1 ? ' → ' : ''}</span>
                ),
              )}
            </div>
          </section>

          <aside className="side">
            <section className="panel">
              <h2>Result</h2>
              <div className="kpis two">
                <div className="kpi"><span>Purity ({targetColour})</span><strong>{(result.purity * 100).toFixed(1)}%</strong></div>
                <div className="kpi"><span>Objects</span><strong>{result.objects.length}</strong></div>
                <div className="kpi"><span>Processing</span><strong>{result.processingMs.toFixed(0)} ms</strong></div>
                <div className="kpi"><span>Verdict</span><strong>{verdict}</strong></div>
              </div>
              <label className="field">
                Target colour
                <select value={targetColour} onChange={(e) => setTargetColour(e.target.value as ColourName)}>
                  {COLOUR_NAMES.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                Pass gate: {(passGate * 100).toFixed(0)}% purity
                <input type="range" min={50} max={98} value={Math.round(passGate * 100)}
                  onChange={(e) => setPassGate(Number(e.target.value) / 100)} />
              </label>
              <h3>Colour composition (by area)</h3>
              {COLOUR_NAMES.filter((name) => result.composition[name] > 0.001).map((name) => (
                <div className="bar-row" key={name}>
                  <span className="swatch" style={{ background: rgbToCss(PALETTE[name]) }} />
                  <span className="bar-label">{name}</span>
                  <div className="bar"><div style={{ width: `${result.composition[name] * 100}%`, background: rgbToCss(PALETTE[name]) }} /></div>
                  <span>{(result.composition[name] * 100).toFixed(1)}%</span>
                </div>
              ))}
              {score && (
                <>
                  <h3>Vs ground truth</h3>
                  <ul className="score-list">
                    <li>Objects found: {score.matched}/{score.groundTruthCount}</li>
                    <li>Colour accuracy: {(score.colourAccuracy * 100).toFixed(0)}%</li>
                    <li>Shape accuracy: {(score.shapeAccuracy * 100).toFixed(0)}%</li>
                    <li>Size accuracy: {(score.sizeAccuracy * 100).toFixed(0)}%</li>
                    <li>Purity error: {score.purityErrorPoints.toFixed(1)} pts (true {(scene.truePurity * 100).toFixed(1)}%)</li>
                  </ul>
                </>
              )}
            </section>

            <section className="panel">
              <h2>Detected objects</h2>
              <div className="table-wrap tall">
                <table>
                  <thead>
                    <tr><th>#</th><th>Colour</th><th>Conf.</th><th>Size</th><th>Shape</th><th>Area px</th></tr>
                  </thead>
                  <tbody>
                    {result.objects.map((o) => (
                      <tr key={o.id}>
                        <td>{o.id}</td>
                        <td><span className="swatch" style={{ background: rgbToCss(PALETTE[o.colour]) }} /> {o.colour}</td>
                        <td>{(o.colourConfidence * 100).toFixed(0)}%</td>
                        <td>{o.size}</td>
                        <td>{o.shape}</td>
                        <td>{o.area}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </aside>
        </main>
      )}

      {tab === 'lighting' && <LightingPanel scene={scene} />}
      {tab === 'history' && (
        <HistoryPanel records={history} onReset={() => setHistory(resetHistory())} />
      )}
      {tab === 'about' && <About />}

      <footer className="muted">
        Demo only: generated sample scenes and your uploaded images are analysed locally in your
        browser. Nothing is uploaded to a server.
      </footer>
    </div>
  );
}

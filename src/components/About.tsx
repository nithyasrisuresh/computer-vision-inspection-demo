export default function About() {
  return (
    <section className="panel prose" aria-label="About and architecture">
      <h2>About this demo</h2>
      <p>
        This is a public, anonymised, browser-based recreation of a material-inspection system I
        built as a Forward Deployed Engineer Intern: a Raspberry Pi with a Sony IMX477 camera
        classifying materials by colour, size, shape and purity, using an HSV+LAB colour-fusion
        algorithm that holds accuracy under varying lighting, with a Flask MJPEG backend, a React
        dashboard and PostgreSQL logging.
      </p>
      <p>
        <strong>Honest boundaries:</strong> this demo runs entirely in your browser on generated
        sample scenes or images you upload. No camera or Raspberry Pi is connected, no client data
        is used, and results on arbitrary photos are estimates — the pipeline assumes objects on a
        fairly uniform tray background.
      </p>

      <h3>How the original edge system maps to this demo</h3>
      <div className="flow" aria-label="Architecture flow">
        <span>Pi + IMX477 camera</span><i>→</i>
        <span>Python / OpenCV pipeline</span><i>→</i>
        <span>Flask MJPEG stream</span><i>→</i>
        <span>React dashboard</span><i>→</i>
        <span>PostgreSQL log</span>
      </div>
      <div className="flow muted-flow" aria-label="Demo architecture flow">
        <span>Generated scene / upload</span><i>→</i>
        <span>TypeScript canvas pipeline</span><i>→</i>
        <span>React UI (this page)</span><i>→</i>
        <span>localStorage history</span>
      </div>

      <h3>The algorithm</h3>
      <ol>
        <li><strong>Segment:</strong> estimate the tray colour from the image corners, compute each pixel's ΔE (LAB colour distance) from it, and threshold with Otsu's method — no hand-tuned brightness cutoff.</li>
        <li><strong>Label:</strong> 4-connected component labelling groups foreground pixels into objects; specks below a minimum area are discarded.</li>
        <li><strong>Classify colour (HSV+LAB fusion):</strong> each object's mean colour is white-balanced against the tray, then scored against the material palette on both hue distance (HSV) and perceptual ΔE (LAB). Hue alone is unstable when saturation drops; LAB alone can confuse similarly-lit colours — the fusion is steadier than either.</li>
        <li><strong>Size &amp; shape:</strong> size from pixel area; shape from bounding-box aspect ratio (elongated) and circularity 4πA/P² (round vs irregular).</li>
        <li><strong>Purity verdict:</strong> area-weighted share of the target colour compared with an adjustable pass gate.</li>
      </ol>

      <h3>Limitations</h3>
      <ul>
        <li>Touching or overlapping objects merge into one component.</li>
        <li>Busy or similarly-coloured backgrounds break the tray assumption.</li>
        <li>Colour classes are a fixed palette, not a learned classifier.</li>
        <li>Sample-scene accuracy is measured against generated ground truth, not real material.</li>
      </ul>

      <h3>60-second demo script</h3>
      <ol>
        <li>Open the mostly-pure scene: point at the overlays, purity verdict and ground-truth score.</li>
        <li>Switch to the contaminated scene: purity drops and the verdict flips to FAIL.</li>
        <li>Toggle the mask view to show segmentation, then open the Lighting tab: purity holds from dim to overexposed and under warm/cool casts.</li>
        <li>Upload any photo of objects on a plain surface and run the same pipeline.</li>
        <li>Finish on History: every inspection is logged with purity, verdict and processing time — the browser equivalent of the PostgreSQL log.</li>
      </ol>
    </section>
  );
}

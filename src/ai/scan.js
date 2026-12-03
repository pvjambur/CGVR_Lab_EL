// Photo or scan of a drawing -> room rectangles (vision model) -> layout (plan-builder).
import { chatJSON, VISION_MODEL } from './groq.js';
import { buildPlanFromRooms } from '../core/plan-builder.js';
import { furnishRoom } from '../core/furnish.js';
import { validateLayout } from '../core/schema.js';

const MAX_SIDE = 1400;

function prompt(w, h) {
  return `You are reading an architectural floor plan drawing (it may be a phone photo of a hand sketch). The image is ${w} x ${h} pixels.
Return JSON only, in this exact shape:
{"name": "short name", "rooms": [{"name": "Living", "x": 0, "y": 0, "w": 4.0, "h": 3.5}],
 "doors": [{"between": ["Living", "Kitchen"]}, {"between": ["Living", "outside"]}],
 "outlinePx": {"x0": 0, "y0": 0, "x1": 0, "y1": 0}}
Rules:
- Every room is an axis-aligned rectangle in metres. x grows to the right, y grows DOWN the page. The top-left outer corner of the house is (0, 0).
- Measure from wall centre line to wall centre line. Neighbouring rooms share edges exactly: a room to the right of another starts at the other's x + w.
- Read written dimensions when present (feet and inches to metres: 1 ft = 0.3048 m, so 12'x10' is 3.66 x 3.05). When a size is missing, estimate it from the drawing proportions against rooms whose size is known. With no dimensions at all, assume a typical bedroom is about 3.6 m wide.
- Include corridors, passages, balconies and utility areas as rooms. Ignore furniture, text blocks and title boxes.
- doors: one entry per door symbol you can see, naming the two rooms it joins, or "outside" for an exterior door.
- outlinePx: pixel box of the outer walls of the house in this image.`;
}

// Downscale and re-encode so photos from a phone stay small enough to send.
export function loadImageFile(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onerror = () => reject(new Error('Could not read the image file'));
    fr.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('That file is not an image the browser can open'));
      img.onload = () => {
        const s = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s);
        const g = cv.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
        g.drawImage(img, 0, 0, cv.width, cv.height);
        resolve({ dataUrl: cv.toDataURL('image/jpeg', 0.85), width: cv.width, height: cv.height });
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}

export async function scanDrawing(image, { catalog, sizeOf, furnish = true, signal }) {
  const spec = await chatJSON({
    model: VISION_MODEL, temperature: 0.1, signal,
    messages: [{ role: 'user', content: [
      { type: 'text', text: prompt(image.width, image.height) },
      { type: 'image_url', image_url: { url: image.dataUrl } },
    ] }],
  });
  if (!Array.isArray(spec.rooms) || !spec.rooms.length) throw new Error('No rooms were recognised in that image. Try a straighter, brighter photo.');
  const rooms = spec.rooms.map(r => ({ name: String(r.name || 'Room'), x: +r.x || 0, y: +r.y || 0, w: +r.w || 0, h: +r.h || 0 }));
  const layout = buildPlanFromRooms({ name: spec.name || 'Scanned plan', rooms, doors: spec.doors });

  // Put the photo under the plan, scaled from the outline box the model reported.
  const o = spec.outlinePx;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const w of layout.walls) for (const [x, y] of [w.a, w.b]) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  if (o && o.x1 > o.x0 && maxX > minX) {
    const ppm = (o.x1 - o.x0) / (maxX - minX);
    layout.plan = { image: image.dataUrl, pxPerM: ppm, originPx: [o.x0 - minX * ppm, o.y0 - minY * ppm] };
  } else {
    layout.plan = { image: image.dataUrl, pxPerM: 50, originPx: [0, 0] };
  }
  if (furnish) for (const r of layout.rooms) furnishRoom(layout, r, sizeOf);
  const v = validateLayout(layout, catalog);
  if (v.errors.length) throw new Error('The scanned plan did not validate: ' + v.errors[0]);
  return { layout, rooms: rooms.length, doors: spec.doors?.length || 0 };
}

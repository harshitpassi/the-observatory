import { grid, randomCatalog, type Mask, type Slice } from "./densityGrid";
let mask: Mask, observed: Float64Array, control: Float64Array;
self.onmessage = ({
  data,
}: {
  data: { mask: Mask; points: Float64Array } | { id: number; slice: Slice };
}) => {
  if ("mask" in data) {
    mask = data.mask;
    observed = data.points;
    control = randomCatalog(mask, observed.length / 3);
  } else {
    const result = grid(mask, observed, control, data.slice);
    self.postMessage({ id: data.id, result });
  }
};

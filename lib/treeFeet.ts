// Where each tree picture's trunk meets the ground, measured from the picture by
// scripts/measure-tree-feet.mjs. Every screen that stands a tree on a tile uses
// this, so a trunk is always in the middle of its square. Don't edit the numbers.

/** [trunk's middle, bottom, width of the base, top of the tree], as shares of the picture. */
export type TreeFoot = readonly [middle: number, bottom: number, base: number, top: number];

export const TREE_FEET: Record<string, TreeFoot> = {
  // measured:start
  sapling: [0.4953, 0.9035, 0.1981, 0.5158],
  growingTree: [0.4906, 0.8402, 0.2689, 0.2801],
  grownTree: [0.4941, 0.8259, 0.342, 0.2484],
  flourishingTree: [0.5012, 0.8244, 0.3632, 0.1978],
  deadTree: [0.5403, 0.8166, 0.5417, 0.1984],
  palmSapling: [0.5218, 0.8829, 0.2653, 0.5032],
  palmGrowing: [0.3208, 0.894, 0.2406, 0.144],
  palmGrown: [0.2246, 0.9541, 0.2913, 0.0593],
  palmFlourishing: [0.2241, 0.9478, 0.2854, 0.121],
  willowSapling: [0.4864, 0.8774, 0.3809, 0.3964],
  willowGrowing: [0.4805, 0.9399, 0.23, 0.0657],
  willowGrown: [0.4351, 0.9778, 0.3467, 0.0364],
  willowFlourishing: [0.4257, 0.9889, 0.3632, 0.0032],
  oakSapling: [0.4404, 0.909, 0.2606, 0.4771],
  oakGrowing: [0.4923, 0.8457, 0.3502, 0.1843],
  oakGrown: [0.5047, 0.9715, 0.5377, 0.1076],
  oakFlourishing: [0.4953, 0.9684, 0.4953, 0.1218],
  cherryBlossomSapling: [0.4858, 0.8853, 0.3962, 0.3916],
  cherryBlossomGrowing: [0.4882, 0.8394, 0.2712, 0.2381],
  cherryBlossomGrown: [0.5029, 0.8362, 0.3078, 0.2381],
  cherryBlossomFlourishing: [0.5094, 0.8521, 0.342, 0.1796],
  mapleSapling: [0.4953, 0.8853, 0.3962, 0.379],
  mapleGrowing: [0.4906, 0.8671, 0.283, 0.2405],
  mapleGrown: [0.4929, 0.8093, 0.3821, 0.2017],
  mapleFlourishing: [0.5, 0.9035, 0.4599, 0.163],
  goldenTreeSapling: [0.4858, 0.8853, 0.3962, 0.4043],
  goldenTreeGrowing: [0.5094, 0.8394, 0.2123, 0.2619],
  goldenTreeGrown: [0.4658, 0.818, 0.3656, 0.2326],
  goldenTreeFlourishing: [0.4788, 0.8671, 0.3962, 0.231],
  cedarSapling: [0.4858, 0.8726, 0.3962, 0.379],
  cedarGrowing: [0.5077, 0.9003, 0.4068, 0.1171],
  cedarGrown: [0.5259, 0.9391, 0.4929, 0.1384],
  cedarFlourishing: [0.5094, 1, 0.6439, 0.0032],
  // measured:end
};

/** A tile's height against its width, as it looks on screen. */
const FLAT = 720 / 1456;

/**
 * Where to draw a tree so the middle of its base is at (0, 0), the middle of the tile.
 * The base is round, so its nearest edge comes a little in front of the middle.
 * `width` and `height` are the size the picture itself is drawn at.
 */
export function standAt(name: string, width: number, height: number) {
  const [middle, bottom, base] = TREE_FEET[name];
  const front = (base * width * FLAT) / 2;
  return {
    left: -middle * width,
    top: front - bottom * height,
    /** The point it sways and grows from. */
    transformOrigin: `${+(middle * 100).toFixed(2)}% ${+(bottom * 100).toFixed(2)}%`,
  };
}

/** The four pictures of a kind of tree, sapling to flourishing, by the names used above. */
export function stageNames(type: string): string[] {
  if (type === 'Basic') return ['sapling', 'growingTree', 'grownTree', 'flourishingTree'];
  const kind = type === 'Golden' ? 'goldenTree' : type[0].toLowerCase() + type.slice(1);
  return ['Sapling', 'Growing', 'Grown', 'Flourishing'].map((stage) => kind + stage);
}

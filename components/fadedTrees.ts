import type { ImageSourcePropType } from 'react-native';

// Every tree at every size, decaying and then decayed, under the name GardenScene
// gives the healthy picture. Each is drawn over the healthy one, on the same
// canvas with the same trunk, so swapping them never moves the tree.
export const FADED_TREES: Record<string, [ImageSourcePropType, ImageSourcePropType]> = {
    sapling: [
        require('../assets/Garden Assets/Tree Types/Basic Trees/Sapling_converted_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Basic Trees/Sapling_converted_Decayed.png'),
    ],
    growingTree: [
        require('../assets/Garden Assets/Tree Types/Basic Trees/Growing_Tree_converted_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Basic Trees/Growing_Tree_converted_Decayed.png'),
    ],
    grownTree: [
        require('../assets/Garden Assets/Tree Types/Basic Trees/Grown_Tree_converted_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Basic Trees/Grown_Tree_converted_Decayed.png'),
    ],
    flourishingTree: [
        require('../assets/Garden Assets/Tree Types/Basic Trees/Flourishing_Tree_converted_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Basic Trees/Flourishing_Tree_converted_Decayed.png'),
    ],
    palmSapling: [
        require('../assets/Garden Assets/Tree Types/Palm Trees/Palm_Sapling_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Palm Trees/Palm_Sapling_Decayed.png'),
    ],
    palmGrowing: [
        require('../assets/Garden Assets/Tree Types/Palm Trees/Palm_Growing_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Palm Trees/Palm_Growing_Decayed.png'),
    ],
    palmGrown: [
        require('../assets/Garden Assets/Tree Types/Palm Trees/Palm_Grown_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Palm Trees/Palm_Grown_Decayed.png'),
    ],
    palmFlourishing: [
        require('../assets/Garden Assets/Tree Types/Palm Trees/Palm_Flourishing_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Palm Trees/Palm_Flourishing_Decayed.png'),
    ],
    oakSapling: [
        require('../assets/Garden Assets/Tree Types/Oak Trees/Oak_Sapling_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Oak Trees/Oak_Sapling_Decayed.png'),
    ],
    oakGrowing: [
        require('../assets/Garden Assets/Tree Types/Oak Trees/Oak_Growing_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Oak Trees/Oak_Growing_Decayed.png'),
    ],
    oakGrown: [
        require('../assets/Garden Assets/Tree Types/Oak Trees/Oak_Grown_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Oak Trees/Oak_Grown_Decayed.png'),
    ],
    oakFlourishing: [
        require('../assets/Garden Assets/Tree Types/Oak Trees/Oak_Flourishing_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Oak Trees/Oak_Flourishing_Decayed.png'),
    ],
    willowSapling: [
        require('../assets/Garden Assets/Tree Types/Willow Trees/Willow_Sapling_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Willow Trees/Willow_Sapling_Decayed.png'),
    ],
    willowGrowing: [
        require('../assets/Garden Assets/Tree Types/Willow Trees/Willow_Growing_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Willow Trees/Willow_Growing_Decayed.png'),
    ],
    willowGrown: [
        require('../assets/Garden Assets/Tree Types/Willow Trees/Willow_Grown_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Willow Trees/Willow_Grown_Decayed.png'),
    ],
    willowFlourishing: [
        require('../assets/Garden Assets/Tree Types/Willow Trees/Willow_Flourishing_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Willow Trees/Willow_Flourishing_Decayed.png'),
    ],
    cherryBlossomSapling: [
        require('../assets/Garden Assets/Tree Types/Cherry Blossom Trees/Cherry_Blossom_Sapling_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Cherry Blossom Trees/Cherry_Blossom_Sapling_Decayed.png'),
    ],
    cherryBlossomGrowing: [
        require('../assets/Garden Assets/Tree Types/Cherry Blossom Trees/Cherry_Blossom_Growing_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Cherry Blossom Trees/Cherry_Blossom_Growing_Decayed.png'),
    ],
    cherryBlossomGrown: [
        require('../assets/Garden Assets/Tree Types/Cherry Blossom Trees/Cherry_Blossom_Grown_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Cherry Blossom Trees/Cherry_Blossom_Grown_Decayed.png'),
    ],
    cherryBlossomFlourishing: [
        require('../assets/Garden Assets/Tree Types/Cherry Blossom Trees/Cherry_Blossom_Flourishing_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Cherry Blossom Trees/Cherry_Blossom_Flourishing_Decayed.png'),
    ],
    mapleSapling: [
        require('../assets/Garden Assets/Tree Types/Maple Trees/Maple_Sapling_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Maple Trees/Maple_Sapling_Decayed.png'),
    ],
    mapleGrowing: [
        require('../assets/Garden Assets/Tree Types/Maple Trees/Maple_Growing_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Maple Trees/Maple_Growing_Decayed.png'),
    ],
    mapleGrown: [
        require('../assets/Garden Assets/Tree Types/Maple Trees/Maple_Grown_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Maple Trees/Maple_Grown_Decayed.png'),
    ],
    mapleFlourishing: [
        require('../assets/Garden Assets/Tree Types/Maple Trees/Maple_Flourishing_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Maple Trees/Maple_Flourishing_Decayed.png'),
    ],
    goldenTreeSapling: [
        require('../assets/Garden Assets/Tree Types/Golden Trees/Golden_Tree_Sapling_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Golden Trees/Golden_Tree_Sapling_Decayed.png'),
    ],
    goldenTreeGrowing: [
        require('../assets/Garden Assets/Tree Types/Golden Trees/Golden_Tree_Growing_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Golden Trees/Golden_Tree_Growing_Decayed.png'),
    ],
    goldenTreeGrown: [
        require('../assets/Garden Assets/Tree Types/Golden Trees/Golden_Tree_Grown_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Golden Trees/Golden_Tree_Grown_Decayed.png'),
    ],
    goldenTreeFlourishing: [
        require('../assets/Garden Assets/Tree Types/Golden Trees/Golden_Tree_Flourishing_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Golden Trees/Golden_Tree_Flourishing_Decayed.png'),
    ],
    cedarSapling: [
        require('../assets/Garden Assets/Tree Types/Cedar Trees/Cedar_Sapling_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Cedar Trees/Cedar_Sapling_Decayed.png'),
    ],
    cedarGrowing: [
        require('../assets/Garden Assets/Tree Types/Cedar Trees/Cedar_Growing_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Cedar Trees/Cedar_Growing_Decayed.png'),
    ],
    cedarGrown: [
        require('../assets/Garden Assets/Tree Types/Cedar Trees/Cedar_Grown_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Cedar Trees/Cedar_Grown_Decayed.png'),
    ],
    cedarFlourishing: [
        require('../assets/Garden Assets/Tree Types/Cedar Trees/Cedar_Flourished_Decaying.png'),
        require('../assets/Garden Assets/Tree Types/Cedar Trees/Cedar_Flourished_Decayed.png'),
    ],
};

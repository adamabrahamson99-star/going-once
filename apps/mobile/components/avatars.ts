import asset0 from '../assets/table/0.png';
import asset1 from '../assets/table/1.png';
import asset2 from '../assets/table/2.png';
import asset3 from '../assets/table/3.png';
import asset4 from '../assets/table/4.png';
import asset5 from '../assets/table/5.png';
import asset6 from '../assets/table/6.png';
import asset7 from '../assets/table/7.png';
import asset8 from '../assets/table/8.png';
import asset9 from '../assets/table/9.png';
import asset10 from '../assets/table/10.png';
import asset11 from '../assets/table/11.png';
import asset12 from '../assets/table/12.png';
import asset13 from '../assets/table/13.png';
import asset14 from '../assets/table/14.png';
import asset15 from '../assets/table/15.png';
import asset16 from '../assets/table/16.png';
import asset17 from '../assets/table/17.png';
import asset18 from '../assets/table/18.png';
import asset19 from '../assets/table/19.png';
import asset20 from '../assets/table/20.png';
import asset21 from '../assets/table/21.png';
import asset22 from '../assets/table/22.png';
import asset23 from '../assets/table/23.png';
import type { ImageSourcePropType } from 'react-native';

export type AvatarMotion = 'peek' | 'bow' | 'wiggle' | 'float' | 'hop';
export type AvatarOption = {
  name: string;
  source: ImageSourcePropType;
  motion: AvatarMotion;
  period: number;
  delay: number;
};

const option = (
  name: string,
  source: ImageSourcePropType,
  motion: AvatarMotion,
  index: number,
): AvatarOption => ({ name, source, motion, period: 1050 + (index % 5) * 130, delay: (index % 7) * 90 });

/** The order stays aligned with the stable avatar-1 through avatar-24 multiplayer IDs. */
export const avatars: readonly AvatarOption[] = [
  option('Bandit raccoon', asset0, 'peek', 0),
  option('Classy poodle', asset1, 'bow', 1),
  option('Cowboy corgi', asset2, 'wiggle', 2),
  option('Detective owl', asset3, 'peek', 3),
  option('Magician rabbit', asset4, 'bow', 4),
  option('Pirate parrot', asset5, 'hop', 5),
  option('Astronaut cat', asset6, 'float', 6),
  option('Chef bear', asset7, 'wiggle', 7),
  option('Disco llama', asset8, 'wiggle', 8),
  option('Knight hedgehog', asset9, 'hop', 9),
  option('Royal frog', asset10, 'hop', 10),
  option('Aviator penguin', asset11, 'float', 11),
  option('Fortune-teller bat', asset12, 'peek', 12),
  option('Ringmaster lion', asset13, 'bow', 13),
  option('Ballerina hippo', asset14, 'wiggle', 14),
  option('Rock-star goat', asset15, 'hop', 15),
  option('Professor capybara', asset16, 'bow', 16),
  option('Gardener mole', asset17, 'peek', 17),
  option('Sailor otter', asset18, 'float', 18),
  option('Tuxedo cat', asset19, 'bow', 19),
  option('Painter elephant', asset20, 'wiggle', 20),
  option('Explorer red panda', asset21, 'peek', 21),
  option('Jazz crocodile', asset22, 'wiggle', 22),
  option('Strongman hamster', asset23, 'hop', 23),
];

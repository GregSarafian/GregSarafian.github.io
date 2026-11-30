import {cities} from './listings.mjs';
const access={
 Greg:cities,
 Annie:['San Diego','New York','San Francisco','Hawaii'],
 John:['San Diego']
};
export const allowedCities=user=>[...(access[user]||[])];

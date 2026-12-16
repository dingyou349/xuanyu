import type {AstroCivilStep} from '../renderers/astroSettings/astroCivilStep';
import type {DirectionChartLike} from './directionTypes';

/** In-memory form state for a visited technique, including unsubmitted edits. */
export type TimedPredictiveSession={
 date:string;time:string;zone:string;step:AstroCivilStep;orb:number;node:boolean;
 applied:{date:string;time:string;zone:string;ad:number;orb:number;node:boolean;revision:number};
 chart:DirectionChartLike;
};

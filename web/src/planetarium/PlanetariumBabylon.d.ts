import { Component } from "react";

export interface PlanetariumBabylonProps {
  fields?: Record<string, any>;
  fieldsAry?: any[];
  chartParams?: Record<string, any>;
  theme?: string;
  active?: boolean;
  runtimeLoadMs?: number;
  [key: string]: any;
}

export class PlanetariumBabylon extends Component<PlanetariumBabylonProps, any> {}
export default PlanetariumBabylon;

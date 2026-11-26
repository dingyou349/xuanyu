declare module 'geomagnetism/lib/model.js' {
  interface ModelOptions {
    epoch: number;
    n_max: number;
    n_max_sec_var: number;
    main_field_coeff_g: number[];
    main_field_coeff_h: number[];
    secular_var_coeff_g: number[];
    secular_var_coeff_h: number[];
  }
  export default class Model {
    constructor(options: ModelOptions);
    point(coords: number[]): { decl: number };
  }
}

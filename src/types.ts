export interface FoodNode {
  name: string;
  lat: number;
  lng: number;
  isHub: boolean;
  active: boolean;
}

export interface SimParams {
  sensorDist: number;
  sensorAngle: number; // in radians
  rotationAngle: number; // in radians
  evaporation: number;
  trailDeposit: number;
  drawTransitLinks: boolean;
  agents: number;
}

export type PresetType = 'kochi' | 'empty';

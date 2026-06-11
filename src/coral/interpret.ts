/**
 * Walk a rewritten L-system module list with a 3D turtle, producing the
 * colony's segment list. Symbols not handled here (e.g. leftover apexes
 * A/H at the tips) simply terminate — they have no geometry.
 */

import { type Module } from './lsystem';
import { type Segment } from './segment';
import { Turtle3D, type TurtleParams } from './turtle';

export function interpret(modules: Module[], r0: number, params: TurtleParams): Segment[] {
  const turtle = new Turtle3D(params, r0);
  for (const m of modules) {
    switch (m.sym) {
      case 'F': turtle.forward(m.p[0]); break;
      case '+': turtle.rotate('z', m.p[0]); break; // yaw left
      case '-': turtle.rotate('z', -m.p[0]); break; // yaw right
      case '&': turtle.rotate('x', m.p[0]); break; // pitch down
      case '^': turtle.rotate('x', -m.p[0]); break; // pitch up
      case '/': turtle.rotate('y', m.p[0]); break; // roll clockwise
      case '\\': turtle.rotate('y', -m.p[0]); break; // roll counter-clockwise
      case '!': turtle.scaleRadius(m.p[0]); break;
      case 'T': turtle.setTropism(m.p[0]); break;
      case '[': turtle.push(); break;
      case ']': turtle.pop(); break;
      default: break;
    }
  }
  return turtle.segments;
}

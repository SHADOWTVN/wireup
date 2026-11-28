/** Breadboard connectivity. */
import { describe, expect, it } from 'vitest';
import { createBreadboard, type Breadboard } from '../src/board/breadboard';

/** Follow fixed connections to see which nodes end up joined together. */
function joinedByFixedWires(bb: Breadboard, a: string, b: string): boolean {
  const parent = new Map<string, string>();
  const findRoot = (x: string): string => {
    while (parent.has(x) && parent.get(x) !== x) x = parent.get(x) as string;
    return x;
  };
  for (const f of bb.fixedConnections) {
    for (const n of [f.a, f.b]) if (!parent.has(n)) parent.set(n, n);
    parent.set(findRoot(f.a), findRoot(f.b));
  }
  return parent.has(a) && parent.has(b) && findRoot(a) === findRoot(b);
}

describe('breadboard', () => {
  it('has 4 modules x 64 columns x 10 rows + 4 strips x 2 lines x 50 holes', () => {
    expect(createBreadboard().holes.size).toBe(4 * 64 * 10 + 4 * 2 * 50);
  });

  it('connects rows A-E of one column as a single node', () => {
    const bb = createBreadboard();
    const n = bb.nodeOfHole('M2.A14') as string;
    for (const r of ['B', 'C', 'D', 'E']) expect(bb.nodeOfHole(`M2.${r}14`)).toBe(n);
    expect(bb.getNode(n)?.holeIds).toHaveLength(5);
  });

  it('connects rows F-J of one column as a single node', () => {
    const bb = createBreadboard();
    const n = bb.nodeOfHole('M1.F7');
    for (const r of ['G', 'H', 'I', 'J']) expect(bb.nodeOfHole(`M1.${r}7`)).toBe(n);
  });

  it('separates row E from row F with the central channel', () => {
    const bb = createBreadboard();
    expect(bb.nodeOfHole('M1.E10')).not.toBe(bb.nodeOfHole('M1.F10'));
  });

  it('does not connect neighbouring columns', () => {
    const bb = createBreadboard();
    expect(bb.nodeOfHole('M3.C20')).not.toBe(bb.nodeOfHole('M3.C21'));
  });

  it('treats the same hole name in different modules as a different node', () => {
    const bb = createBreadboard();
    expect(bb.nodeOfHole('M1.A5')).not.toBe(bb.nodeOfHole('M2.A5'));
  });

  it('has column 64 but not column 65', () => {
    const bb = createBreadboard();
    expect(bb.getHole('M4.J64')).toBeDefined();
    expect(bb.getHole('M4.J65')).toBeUndefined();
  });

  it('gives each rail line 50 holes in two halves of 25', () => {
    const bb = createBreadboard();
    let halves = 0;
    bb.nodes.forEach((node, id) => {
      if (id.startsWith('R')) {
        expect(node.holeIds, id).toHaveLength(25);
        halves += 1;
      }
    });
    expect(halves).toBe(4 * 2 * 2);
  });

  it('keeps the two halves of a rail line separate in the plastic', () => {
    const bb = createBreadboard();
    expect(bb.nodeOfHole('R1.+5')).not.toBe(bb.nodeOfHole('R1.+40'));
    expect(bb.nodeOfHole('R1.+31')).toBe('R1.+L');
    expect(bb.nodeOfHole('R1.+34')).toBe('R1.+R');
  });

  it('puts rail holes in groups of five with gaps', () => {
    const bb = createBreadboard();
    for (const c of [3, 7, 9, 31, 34, 62]) expect(bb.getHole(`R1.+${c}`), `column ${c}`).toBeDefined();
    for (const c of [1, 2, 8, 32, 33, 39, 63, 64]) expect(bb.getHole(`R1.+${c}`), `gap ${c}`).toBeUndefined();
  });

  it('joins the halves of every rail line with a bridge wire that occupies two holes', () => {
    const bb = createBreadboard();
    for (let m = 1; m <= 4; m++) {
      for (const p of ['+', '-']) {
        const bridge = bb.fixedConnections.find((f) => f.id === `bridge-R${m}${p}`);
        expect(bridge, `bridge R${m}${p}`).toBeDefined();
        expect(bridge?.color).toBe(p === '+' ? 'red' : 'black');
        const [h0, h1] = bridge?.holes as [string, string];
        expect(bb.reservedHoles.get(h0)?.id).toBe(bridge?.id);
        expect(bb.reservedHoles.get(h1)?.id).toBe(bridge?.id);
      }
    }
  });

  it('connects every red half-line to +5 V and every blue half-line to ground, without a short', () => {
    const bb = createBreadboard();
    for (let m = 1; m <= 4; m++) {
      for (const side of ['L', 'R']) {
        expect(joinedByFixedWires(bb, `R${m}.+${side}`, 'SUPPLY+'), `R${m}.+${side}`).toBe(true);
        expect(joinedByFixedWires(bb, `R${m}.-${side}`, 'SUPPLY-'), `R${m}.-${side}`).toBe(true);
      }
    }
    expect(joinedByFixedWires(bb, 'SUPPLY+', 'SUPPLY-')).toBe(false);
  });

  it('rejects unknown hole names (row letters are uppercase, as printed)', () => {
    const bb = createBreadboard();
    expect(bb.getHole('M9.A1')).toBeUndefined();
    expect(bb.nodeOfHole('M1.K1')).toBeUndefined();
    expect(bb.getHole('M1.a1')).toBeUndefined();
  });

  it('stays configurable in size', () => {
    expect(createBreadboard({ modules: 2 }).holes.size).toBe(2 * 64 * 10 + 2 * 2 * 50);
  });
});

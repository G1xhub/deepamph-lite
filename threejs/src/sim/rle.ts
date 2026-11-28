// Run-length codec shared by the save system (localStorage), the multiplayer
// client (world snapshots) and the standalone server (persistence). Pure
// functions, no DOM or Node imports — safe in every environment.

type RleArray = Uint16Array | Uint8Array;

export function rleEncode(arr: RleArray): number[] {
  const out: number[] = [];
  let run = 1;
  for (let i = 1; i <= arr.length; i++) {
    if (i < arr.length && arr[i] === arr[i - 1] && run < 65535) run++;
    else { out.push(run, arr[i - 1]); run = 1; }
  }
  return out;
}

export function rleDecode(data: number[], target: RleArray): void {
  let p = 0;
  for (let i = 0; i < data.length; i += 2) {
    const run = data[i], v = data[i + 1];
    target.fill(v, p, p + run);
    p += run;
  }
}

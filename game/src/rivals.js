// The rivals of RAINLINE GP: 24 named drivers with a temper each, the field the
// cover counts. Seven of them race on the STORMRING grid; the other seventeen
// wait in the almanac. A temper is the one line the rival card quotes mid-race:
// what that driver does next, and how to beat it.

// The 24-driver field. Counted by the cover line "24 RIVALS".
export const RIVALS = [
  { name: 'MARA VOSS', temper: 'BRAKES LATE INTO T1', tip: 'LET HER RUN WIDE, CUT BACK' },
  { name: 'DARIO KENT', temper: 'DEFENDS THE INSIDE', tip: 'FAKE INSIDE, TAKE THE OUTSIDE' },
  { name: 'LENA FALK', temper: 'CUTS THE PUDDLES', tip: 'FOLLOW HER LINE, NOT HER SPEED' },
  { name: 'OTTO BRYN', temper: 'EARLY ON THE POWER', tip: 'OUT-BRAKE HIM INTO T5' },
  { name: 'SANA ITO', temper: 'DRIFTS EVERY HAIRPIN', tip: 'HER TYRES DIE FIRST — WAIT' },
  { name: 'KASPER DUNE', temper: 'BLOCKS THE RACING LINE', tip: 'PUSH HIM WIDE ON THE STRAIGHT' },
  { name: 'IVY SOLEN', temper: 'SAVES TYRES ALL RACE', tip: 'SHE IS FAST LATE — PASS EARLY' },
  { name: 'RUFUS HALE', temper: 'DIVES UP THE INSIDE', tip: 'LEAVE THE DOOR SHUT' },
  { name: 'TAMSIN WREN', temper: 'BRAKES EARLY, EXITS FAST', tip: 'COPY HER EXIT, NOT HER ENTRY' },
  { name: 'JORY PELL', temper: 'WEAVES ON THE STRAIGHT', tip: 'SLIPSTREAM, THEN GO' },
  { name: 'BRAM HESKETH', temper: 'OVERDRIVES IN THE RAIN', tip: 'HE SPINS BY LAP 3 — BE THERE' },
  { name: 'CASS MERRIDEW', temper: 'NEVER LIFTS', tip: 'PUDDLES PUNISH HER — STAY DRY' },
  { name: 'IDA MARROW', temper: 'LATE BRAKER, SLOW EXIT', tip: 'TAKE HER ON THE EXIT' },
  { name: 'VESNA ORLO', temper: 'HUNTS THE DRY LINE', tip: 'THE DRY LINE MOVES EACH LAP' },
  { name: 'NILS FROST', temper: 'PERFECT IN THE DRY', tip: 'RAIN IS YOUR ALLY AGAINST HIM' },
  { name: 'PETRA LIND', temper: 'SLOW IN, FAST OUT', tip: 'DO NOT FOLLOW HER IN' },
  { name: 'GUS TANNER', temper: 'BULLIES THE KERBS', tip: 'KERBS ARE WET — HE WILL SLIP' },
  { name: 'MIRA SOL', temper: 'ONE MOVE, THEN GONE', tip: 'COVER THE INSIDE ONCE' },
  { name: 'ELI VANCE', temper: 'SAVES FUEL, LOSES TIME', tip: 'HE FADES AFTER LAP 2' },
  { name: 'NOOR HADDAD', temper: 'BRAKES IN THE PUDDLE', tip: 'AQUAPLANE IS HER WEAKNESS' },
  { name: 'FINN OKAFOR', temper: 'ATTACKS ON LAP 1 ONLY', tip: 'SURVIVE LAP 1, HE IS DONE' },
  { name: 'GRETA MOSS', temper: 'STEADY AS RAIN', tip: 'NO MISTAKES — OUT-DRIVE HER' },
  { name: 'HUGO BALE', temper: 'SPINS, THEN CHARGES', tip: 'GIVE HIM ROOM AFTER A SPIN' },
  { name: 'ALBA RUIZ', temper: 'QUEEN OF THE WET', tip: 'BEAT HER ON THE DRY BITS' },
];

export function rivalCard(name) {
  return RIVALS.find((r) => r.name === name) || RIVALS[0];
}

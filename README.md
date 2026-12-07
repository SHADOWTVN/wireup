# WireUp

WireUp is a breadboard and logic-chip practice bench that runs in your browser. You place wires, resistors, LEDs, push-button switches, relays and 74HC-series logic chips on a drawn breadboard, switch the power on, and a simulator works out what your circuit does: which LEDs light, what each chip pin reads, what the displays show, and what goes wrong.

It is a free-build sandbox: there are no tasks to complete. WireUp describes what you have built and warns about electrical mistakes; it never tells you what to build.

## Features

- **Breadboard:** four modules of 64 columns, rows A–E and F–J on either side of a central channel, with split power rails, pre-installed bridge wires and a 5 V supply with overload protection.
- **Parts:** wire (with bends), 220 Ω resistor, LED (red or yellow), push-button changeover switch (pins COM, 1 and 0), and a relay with two changeover switches.
- **Chips:** 74HC02 (NOR), 74HC04 (NOT), 74HC08 (AND), 74HC32 (OR), 74HC86 (XOR), 74HC4511 (BCD to 7-segment decoder), 74HC283 (4-bit adder), 74HC573 (latches), 74HC574 (flip-flops), 74HC257 (multiplexers) and a 62256-type 32K × 8 static RAM.
- **I/O board**, cabled to rows A–B of the top module in one of three setups, chosen on the I/O board:
  - **Switches + LEDs** (2 ribbon cables): eight switches (Q, M and N keep their value; A to E are 1 only while held, and Shift+click keeps one held), each giving its value and its complement, and eight LEDs with a 7-segment display;
  - **Keypad + hex display** (3 ribbon cables): a keypad that drives a 16-bit number on pins K15–K0, switches M, N and A to D with LEDs 0–7, and a hex display that reads 16 inputs L15–L0. Q, E and the 7-segment display are not connected (they are greyed out);
  - **Simple computer board** (3 cables): the simple computer board's 19-signal control ribbon, the middle connector (switches M, N and A to D with LEDs 0–7), and the keypad, whose 8 low bits drive the board's ExtBus. The 7-segment display and the hex display's circuit line are not connected (greyed out); see [The simple computer board](#the-simple-computer-board);
  - the hex display shows two lines of four hex digits: the circuit's 16 inputs (with leading zeros; "?" for a digit with an undefined input; an input with nothing on it reads 0), and, after ENTER, what the keypad sends. Press ENTER, type up to four hex digits, and press ENTER again to send them; while you type, the first line keeps the value it had at the first ENTER;
  - switching the setup keeps every wire and part, can be undone, and is saved with the circuit. It is refused if a part sits in a hole the other setup's connectors need.
- **English and Greek:** the language switch at the top of the page changes all screen text at once, without losing your board. The first visit follows the browser's language; after that WireUp remembers your choice.
- **Info cards:** double-click a chip, the relay, an LED, a push-button switch or a resistor on the board (or select one and press Enter) to see what it does, its pins with each pin's role, a few facts, and what is happening now. This works with Select or any part tool, as long as no placement or move is in progress, and never places anything. A chip's card also has its gates, its function table where the datasheet has a short one, the live pin levels and the datasheet it follows; the LED, switch and resistor cards show illustrative example values, not datasheet ones. The wire has no card. The hex display has its own card. A line under the parts tray says where to look.
- **Connection comments:** after each wire or part you place, move or remove, WireUp says in plain words what it now touches, for example "U1 pin 1 now follows U2 pin 3". They can be turned off with **Explain connections** in the Connections panel.
- **Mistake checks:** warnings grouped by severity (danger, warning, note): short circuits, chips without power or with their power reversed, outputs on a power line or joined together, floating inputs, overloaded LEDs and outputs, and outputs turned off by a control pin. Mistakes that show in how the circuit is built are reported while the power is still off. Click a warning to outline its parts on the board.
- **Parts never overlap:** no hole holds two leads, and no part sits on another part's body: a relay's body covers rows E and F over its width, a push-button switch covers the holes between its pins, and a 62256-type RAM covers rows E to G over 14 columns. Placing or moving such a part is refused with a message that names the hole. Wires have no body and may cross any body, but each of their two ends follows the same rules. A saved circuit is loaded as it is stored.
- **Undo and redo:** every change to the board can be undone with Ctrl+Z and redone with Ctrl+Y or Ctrl+Shift+Z (Cmd on a Mac), or with the Undo and Redo buttons, including clearing the board, loading a circuit and switching the setup. Up to 100 steps; the history starts empty on each visit.
- **Clock:** relays take a few milliseconds to move, so WireUp keeps a clock. Its time and a Run/Pause button are beside the board; under **Advanced** you can slow it down, step it 1 ms at a time while paused, reset it, and watch a relay's coil current on a graph.
- **Saving:** your board is saved in the browser as you work; you can also save named circuits, and export them to or import them from a file.

## The simple computer board

A drawn 8-bit datapath board with 12-bit instruction words. It has only control signals: you build the control from chips on the breadboard, or drive the signals by hand. WireUp has no instruction set, no assembler and no programs for it, and its memories start empty.

**What is on it**

- **Instruction memory (IMEM):** 256 words of 12 bits, addressed by PC. Its `opcode` (bits 11–8) goes out to the breadboard; `iaddr` (bits 7–0) goes into the datapath.
- **PC:** 8 bits, loaded with `nxtPC` when `pcLd` is 1. `pcMd` picks `nxtPC`: 0 gives PC+1, 1 gives the BUS.
- **ADDR:** `iaddr` when `addrMd` is 0, TMP when it is 1. **TMP** loads the BUS on every clock edge.
- **Data memory (DM):** 256 bytes at ADDR. `dmRd` puts DM[ADDR] on the BUS; `dmWr` writes the BUS into DM[ADDR] on the clock edge.
- **ALU:** A is ACC, B is the BUS. `aluMd` 000 gives A+B, 001 A−B, 010 A AND B, 011 NOT(A OR B), 1xx B, all mod 256. **ACC** loads the ALU's result when `accLd` is 1. `accSign` is ACC bit 7 and `accZero` is 1 when ACC is 00.
- **BUS:** four drivers, `dmRd` (DM), `acc2bus` (ACC), `ext2bus` (ExtBus) and `im2bus` (`iaddr`). With no driver on, or two or more, the BUS has no defined value: its display shows pseudo-random values that change about every 0.5 s, the board shows "BUS value not defined", and with two or more drivers the Warnings panel shows a warning. Nothing is damaged.
- **Clock:** `ck` is the CLK push-button OR the ribbon's `clock2P` input. Registers load on its rising edge, and the Cycle display counts the edges.
- **Displays:** nine two-digit hex displays (nxtPC, PC, iaddr, ADDR, TMP, BUS, alu, ACC and Cycle), showing A b c d E F.
- **LEDs:** red for each BUS driver that is on and for `ck`; green for `opcode` 3–0, `accSign` and `accZero`; yellow for the other control inputs, including both inputs of each multiplexer (one of the two is always lit) and the load enables of PC and ACC.
- **Push-buttons:** every control input except `aluMd` has one that inverts the input while you hold it, also when a wire drives it. Shift+click keeps a button held, so you can press CLK meanwhile. **Reset** sets PC and Cycle to 0 and keeps the memories.

**How to use it**

1. On the I/O board, choose the setup **Simple computer board**. The board and its memory editor appear below the breadboard.
2. Wire your control circuit to the control ribbon in row A–B, columns 3–21 of module 1. Point at a hole to see which signal it carries. A control input with nothing on it reads 0.
3. Type the memory contents in the **memory editor**. IMEM takes 3 hex digits per word and DM takes 2: type them and press Enter or Tab. The word the board reads now is outlined (IMEM at PC, DM at ADDR). **Clear memories** sets both memories to 00.
4. Switch the power on. Press CLK, or clock the board from your circuit through `clock2P` (for example with switch A from the middle connector). To put a value on ExtBus, type it on the keypad and press ENTER: the keypad's 8 low bits are ExtBus.

The memories are saved with your circuit, in the autosave and in named saves and exported files, like the cable setup. Older saves without memories load with all 00.

**Simulation choices.** These are decisions WireUp makes, not facts about real hardware:

- **[APP CHOICE]** Registers load on the rising edge of `ck`.
- **[APP CHOICE]** `dmWr` writes the BUS into DM[ADDR] on the clock edge.
- **[APP CHOICE]** Reset also sets Cycle to 0.
- **[APP CHOICE]** Power on sets PC, ACC, TMP and Cycle to 0 and keeps the memories. A new circuit, and Clear memories, give all 00.
- **[APP CHOICE]** Whatever loads from an undefined BUS on a clock edge (PC with `pcMd` 1, TMP, ACC through the ALU, a DM write) gets the pseudo-random value the BUS display shows at that moment. Only the control inputs have pull-downs, not the BUS.
- **[APP CHOICE]** A control input between the logic thresholds counts as 0, and the Warnings panel says so.
- **[APP CHOICE]** Cycle counts to FF and then starts again at 00.

**Not verified.** These come from our best reading and are not checked on real hardware:

- **[UNVERIFIED]** The order of the 19 signals on the control ribbon (every position shows its signal's name). From the left: pc_Ld, pc_Md, im2bus, addr_Md, dmRd, dmWr, aluMd_2, aluMd_1, aluMd_0, accLd, acc2bus, ext2bus, opcode_3, opcode_2, opcode_1, opcode_0, accSign, accZero, clock2P.
- **[UNVERIFIED]** The connector columns: the control ribbon at columns 3–21 and the middle connector at columns 23–42.
- **[UNVERIFIED]** The encoding of `accSign` (ACC bit 7) and `accZero` (1 when ACC is 00).
- **[UNVERIFIED]** TMP loading the BUS on every clock edge.

## How to use it

On your first visit a short guide opens: placing parts, how the breadboard's holes are connected, the power and the I/O board, and where to look when something goes wrong. The **?** button at the top of the page opens it again.

1. Pick a part in the tray and click holes on the breadboard to place it. A wire takes two clicks (Shift+click holes on the way to bend it); a chip takes one, on the hole for its upper-left pin.
2. Point at a hole to see what it is connected to. Click a part to select it; press Delete to remove it. Ctrl+Z undoes a change.
3. Switch the power on with the power supply's switch. LEDs and the displays show what your circuit does. You can keep changing the circuit with the power on; on a real bench, switch the power off first. Press the I/O board's switches and type on its keypad.
4. Read the Warnings and Connections panels to understand what you built.

Click a side panel's title to open or close it; WireUp remembers which are open. A closed Warnings panel still shows how many warnings there are. The clock's time and Run/Pause are in the side column; its speed, 1 ms steps, Reset clock and the relay coil-current graph are under **Advanced**, below the board.

## Running it locally

You need [Node.js](https://nodejs.org/) 20.19 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:5173. The port is fixed, because saved circuits belong to the address the page runs at.

Other commands:

```bash
npm test            # run the tests
npm run typecheck   # check the TypeScript
npm run build       # build a static site into dist/
npm run preview     # serve the built site locally
```

The built site in `dist/` uses relative paths, so it can be served from any folder, for example as a GitHub Pages project site.

## How it works

The code is in these folders, from the board up to the screen:

- `src/board`: the breadboard (which holes are connected), the I/O board in its three setups and the control ribbon, the keypad.
- `src/components`: every part: its pins and footprint, and for each chip the logic of its datasheet's function table. `datapath.ts` lists the simple computer board's signals, displays and ribbon.
- `src/circuit`: the parts placed on the board, the undo history, and the workbench (`workbench.ts`), which owns the board, its parts and the I/O board's setup. Switching the setup, loading a save and undo all go through it, because the I/O board's connectors must come off before parts move and go back on after.
- `src/sim`: `engine.ts` solves the voltages and currents (nodal analysis, trying each LED off or on until the answer is consistent); `bench.ts` settles the chips and relays around it; `timing.ts` adds the relays' delays; `datapath.ts` is the simple computer board's logic (its signals and the clock edge), with no electrics.
- `src/explain`: the mistake checks and connection comments, as data.
- `src/storage`: saves in the browser, and export and import.
- `src/ui` and `src/App.tsx`: the screen (React) and the clock that runs time (`clockEngine.ts`); `DatapathBoard.tsx`, `MemoryEditor.tsx` and `hooks/useDatapath.ts` draw and run the simple computer board; `src/i18n`: the two languages (all Greek text is in `el.ts`).

Some decisions behind it:

- **Chips are part of the electrical circuit.** An output driving 1 is a small resistance from the pin to the chip's own + pin, and driving 0, to its ground pin. It is solved with everything else, so an output into a short, into another output or into an LED is caught by the same calculation, and a chip without power drives nothing.
- **A moment settles in rounds.** Solve, read every chip's inputs, change the outputs that differ, and solve again until nothing changes. After 6 rounds only one output changes per round, picked at random, so two gates racing each other settle one way or the other, as on a real bench.
- **Relays are the only parts with time.** The clock moves them after their delays; a stretch of time without a relay event is one "moment", and the clock tells the screen once per moment, not at every tick.
- **Warnings, comments and messages are data.** The simulator never writes text; the dictionaries (`src/i18n/en.ts` and `el.ts`) turn each one into English or Greek.

## Known limitations

- **DC only.** The simulator solves voltages and currents at each moment. There are no capacitors, transistors or analog waveforms.
- **Logic, not timing.** Chips follow the function tables of the datasheets listed under Sources: latches hold, flip-flops load on a rising clock edge, the RAM reads and writes. Real-chip timing is not modelled: there are no propagation delays, setup and hold times or minimum pulse widths. For example, the 74HC4511 and 74HC573 latches and the 74HC574 flip-flops never misread data that changes too close to their latch or clock edge; when data changes at the same moment as the edge, WireUp uses the data from just before. Gates switch instantly too, so loops of gates either settle or are reported as never settling, and a ring oscillator made only of gates cannot run. Relays are the only parts with delays.
- **Fast switching on screen.** The board shows the state at the end of each screen frame. Things that switch faster than the screen, like a buzzing relay, can look still. The time graph under Advanced shows what really happens.
- **Illustrative parts.** The relay, the keypad, the hex display and the I/O board have no datasheet behind them. Their values and behaviour are illustrative examples, not checked against real hardware: the relay's coil resistance, pull-in and drop-out currents, 5 ms and 3 ms delays and footprint; its contacts, which are ideal (no resistance, bounce or current limit); the keypad's typing rules; and the I/O board's output strength and its inputs' pull-down.
- **Simplified electrical values.** These are typical values, not taken from a specific part's datasheet: the LED model (one model for every colour), the logic thresholds, the chips' output resistance and the current above which an output counts as overloaded, the supply's 5 V and its overload limit, and the 220 Ω resistor (the only resistor value).
- **Undefined inputs.** An input that is floating or between the logic thresholds reads as "undefined", and outputs that depend on it drive nothing. One exception, while a circuit settles after a change: if an input is undefined only because the chip output driving it has not settled yet (a chip just placed, or a gate still deciding), the gate reading it keeps its last output meanwhile. On a real chip a floating input is unpredictable: the datasheets say inputs must never be left floating.
- **Memory.** Latches (the 74HC4511's included), flip-flops and the RAM lose their contents when the power is switched off.
- **Random outcomes.** Two things are decided at random, as on a real bench where they depend on tiny differences between parts. When a latch, a flip-flop, the 74HC4511 or the RAM is powered, its contents start random. When gates in a symmetric loop (two inverters feeding each other, say) race at power-up, which one wins is random. So the same board can behave differently after a reload. Everything else follows from the inputs.
- **Settle limit.** At each moment the gates get up to 40 rounds to settle. A circuit that needs more, such as a very deep or wide chain of gates, can be reported as never settling.
- **Relay inputs.** When a relay decides whether to move, it can use the circuit's inputs from one screen frame earlier.
- **Keypad:** * types E and # types F. Keys pressed before ENTER, and a fifth digit, are ignored. The keypad starts over at 0000 when the power switch is turned off, but not when the overload protection cuts the power.
- **Connector positions are approximate.** The columns of every connector (Switches + LEDs: switches 3–19, LEDs and display 45–61; Keypad + hex display: keypad 3–18, middle 23–42, hex display 47–62) are not yet checked on a real bench. Parts cannot go in those holes, and saved circuits with parts there are refused.
- **Mistake checks.** The checks that need no power look only at wires: a short through a pressed switch or a relay contact is found only with the power on. A chip with nothing wired to it is not checked, and floating inputs are reported only for gates whose output is in use.
- **Connection comments** count only wires and the breadboard's own strips as joining things: resistors, LEDs, switches and relay contacts do not.
- **Simple computer board.** It is a logic model of the board, not of its chips: its outputs drive the breadboard like the I/O board's outputs, its control inputs are read like the I/O board's inputs (with the same example pull-down), and its own displays, LEDs and buttons have no electrical model. There are no delays inside it: on a clock edge the registers load the values from just before the edge. When your circuit clocks the board from the board's own outputs, at most 8 edges are taken per screen frame. Undo does not cover memory edits, and undoing a load keeps the loaded memories. The memory editor shows the memories as they are now, including what the board writes into DM.
- **Saves stay in this browser**, at this address. There is no account or cloud; use Export to keep a copy. WireUp opens only its own save files.

## Sources

Pinouts, pin names and logic behaviour come from these datasheets; each chip card names its own. The relay, the keypad, the hex display, the I/O board and the simple computer board have none (see Known limitations and The simple computer board).

| Part | Datasheet |
|---|---|
| 74HC02 | Texas Instruments SN74HC02, SCLS076G (December 2020) |
| 74HC04 | Texas Instruments SN74HC04, SCLS078H (April 2021) |
| 74HC08 | Texas Instruments SN74HC08, SCLS081J (February 2025) |
| 74HC32 | Texas Instruments SN74HC32, SCLS200F (April 2021) |
| 74HC86 | Texas Instruments SN74HC86, SCLS100F (April 2021) |
| 74HC4511 | Texas Instruments CD74HC4511, SCHS279E (August 2022) |
| 74HC283 | Texas Instruments CD74HC283, SCHS176E (July 2022) |
| 74HC573 | Texas Instruments SN74HC573A, SCLS147G (April 2022) |
| 74HC574 | Texas Instruments SN74HC574, SCLS148H (May 2022) |
| 74HC257 | Texas Instruments SN74HC257, SCLS224C (March 2022) |
| 62256-type RAM | Alliance Memory AS6C62256, v1.2 (23 March 2016) |

## Licence

MIT. See [LICENSE](LICENSE).

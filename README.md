# WireUp

WireUp is a breadboard and logic-chip practice bench that runs in your browser. You can place wires, resistors, LEDs, push-button switches, relays and 74HC-series logic chips on a virtual breadboard, then switch on the power and see what your circuit does. The simulator works out which LEDs light up, what each chip pin reads, what appears on the displays and whether anything is wrong with the circuit.

WireUp is a free-build sandbox, so there are no tasks or exercises to complete. It explains what you have built and points out electrical mistakes, but it doesn't tell you what to build.

## Features

- **Breadboard:** Four modules, each with 64 columns and rows A–E and F–J on either side of a central channel. The board has split power rails, pre-installed bridge wires and a 5 V supply with overload protection.

- **Parts:** Wires with bends, a 220 Ω resistor, red or yellow LEDs, push-button changeover switches (pins COM, 1 and 0), and relays with two changeover switches.

- **Chips:** 74HC02 (NOR), 74HC04 (NOT), 74HC08 (AND), 74HC32 (OR), 74HC86 (XOR), 74HC4511 (BCD to 7-segment decoder), 74HC283 (4-bit adder), 74HC573 (latches), 74HC574 (flip-flops), 74HC257 (multiplexers) and a 62256-type 32K × 8 static RAM.

- **I/O board:** Connects to rows A–B of the top module through ribbon cables. It has three setups, which you can select directly on the I/O board:

  - **Switches + LEDs** (2 ribbon cables): Eight switches (Q, M and N keep their values; A to E are active only while held. Shift+click keeps a switch held). Each switch provides both its value and its complement. The setup also has eight LEDs and a 7-segment display.

  - **Keypad + hex display** (3 ribbon cables): A keypad that sends a 16-bit number through pins K15–K0, switches M, N and A to D with LEDs 0–7, and a hex display that reads 16 inputs, L15–L0. Q, E and the 7-segment display are not connected and appear greyed out.

  - **Simple computer board** (3 cables): The simple computer board's 19-signal control ribbon, the middle connector (switches M, N and A to D with LEDs 0–7), and the keypad, whose 8 low bits drive the board's ExtBus. The 7-segment display and the hex display's circuit line are not connected and appear greyed out. See [The simple computer board](#the-simple-computer-board).

  - The hex display shows two lines of four hex digits. The first shows the circuit's 16 inputs, including leading zeros. A digit appears as "?" if one of its inputs is undefined; an input with nothing connected reads 0. The second line shows what the keypad sends after ENTER. Press ENTER, type up to four hex digits, then press ENTER again to send them. While typing, the first line keeps the value it had when you first pressed ENTER.

  - Changing the setup keeps all wires and parts in place. The change can be undone and is saved with the circuit. WireUp refuses the switch if a part is occupying a hole needed by the connectors in the other setup.

- **English and Greek:** The language switch at the top of the page changes all screen text without affecting the board. On the first visit, WireUp follows the browser's language. After that, it remembers your choice.

- **Info cards:** Double-click a chip, relay, LED, push-button switch or resistor on the board to open its info card. You can also select a part and press Enter. The card explains what the part does, shows its pins and their roles, gives a few facts and displays its current state. This works with Select or any part tool, provided you aren't in the middle of placing or moving something. Opening a card never places anything on the board. Chip cards also include their gates, a function table where the datasheet provides a short one, live pin levels and the datasheet the chip follows. The LED, switch and resistor cards show illustrative example values rather than datasheet values. Wires don't have info cards, but the hex display has its own. A line below the parts tray tells you where to look.

- **Connection comments:** Whenever you place, move or remove a wire or part, WireUp describes what it now connects to. For example: "U1 pin 1 now follows U2 pin 3". You can turn these comments off using **Explain connections** in the Connections panel.

- **Mistake checks:** Warnings are grouped by severity: danger, warning and note. They cover short circuits, chips without power or with reversed power, outputs connected to power lines or to other outputs, floating inputs, overloaded LEDs and outputs, and outputs disabled by a control pin. Mistakes that can be identified from the wiring are reported even when the power is off. Click a warning to highlight the relevant parts on the board.

- **Parts never overlap:** Two leads cannot occupy the same hole, and parts cannot be placed on top of each other's bodies. A relay's body covers rows E and F across its width, a push-button switch covers the holes between its pins, and a 62256-type RAM covers rows E to G across 14 columns. If you try to place or move a part into an occupied area, WireUp refuses and tells you which hole is causing the problem. Wires have no body, so they can cross over other parts, but both ends still follow the same placement rules. Saved circuits are loaded as they were stored.

- **Undo and redo:** Changes to the board can be undone with Ctrl+Z and redone with Ctrl+Y or Ctrl+Shift+Z (Cmd on a Mac). You can also use the Undo and Redo buttons. This includes clearing the board, loading a circuit and changing the I/O board setup. The history holds up to 100 steps and starts empty on each visit.

- **Clock:** Relays need a few milliseconds to move, so WireUp has its own clock. You can see the time and use Run/Pause beside the board. Under **Advanced**, you can change the speed, step forward by 1 ms while paused, reset the clock and view a graph of a relay's coil current.

- **Saving:** Your board is saved in the browser as you work. You can also save circuits by name, or export them to a file and import them again later.

## The simple computer board

The simple computer board is a drawn 8-bit datapath with 12-bit instruction words. It works through control signals: you build the control circuit using chips on the breadboard, or set the signals by hand. WireUp doesn't provide an instruction set, assembler or programs for the board, and its memories start empty.

**What is on it**

- **Instruction memory (IMEM):** 256 words of 12 bits, addressed by PC. Its `opcode` (bits 11–8) goes out to the breadboard, while `iaddr` (bits 7–0) goes into the datapath.

- **PC:** 8 bits, loaded with `nxtPC` when `pcLd` is 1. `pcMd` selects the source of `nxtPC`: 0 gives PC+1, while 1 gives the BUS.

- **ADDR:** Uses `iaddr` when `addrMd` is 0 and TMP when it is 1. **TMP** loads the BUS on every clock edge.

- **Data memory (DM):** 256 bytes addressed through ADDR. `dmRd` puts DM[ADDR] on the BUS, while `dmWr` writes the BUS into DM[ADDR] on the clock edge.

- **ALU:** A is ACC and B is the BUS. `aluMd` selects the operation: 000 gives A+B, 001 gives A−B, 010 gives A AND B, 011 gives NOT(A OR B), and 1xx gives B. All results are mod 256. **ACC** loads the ALU's result when `accLd` is 1. `accSign` is ACC bit 7, and `accZero` is 1 when ACC is 00.

- **BUS:** Has four possible drivers: `dmRd` (DM), `acc2bus` (ACC), `ext2bus` (ExtBus) and `im2bus` (`iaddr`). The BUS has no defined value when no driver is on or when two or more drivers are active. In that case, its display shows pseudo-random values that change about every 0.5 s, and the board displays "BUS value not defined". If two or more drivers are active, the Warnings panel also shows a warning. Nothing is damaged.

- **Clock:** `ck` is the CLK push-button OR the ribbon's `clock2P` input. Registers load on its rising edge, and the Cycle display counts the edges.

- **Displays:** Nine two-digit hex displays show `nxtPC`, PC, `iaddr`, ADDR, TMP, BUS, alu, ACC and Cycle. They use A b c d E F for the hex digits.

- **LEDs:** Red LEDs show which BUS drivers are on and whether `ck` is active. Green LEDs show `opcode` 3–0, `accSign` and `accZero`. Yellow LEDs show the other control inputs, including both inputs of each multiplexer (one of the two is always lit) and the load enables of PC and ACC.

- **Push-buttons:** Every control input except `aluMd` has a button that inverts its input while held, even when a wire is driving it. Shift+click keeps a button held, so you can press CLK at the same time. **Reset** sets PC and Cycle to 0 without clearing the memories.

**How to use it**

1. On the I/O board, select the **Simple computer board** setup. The board and its memory editor will appear below the breadboard.

2. Connect your control circuit to the control ribbon in row A–B, columns 3–21 of module 1. Point at a hole to see which signal it carries. A control input with nothing connected reads 0.

3. Enter the memory contents in the **memory editor**. IMEM uses 3 hex digits per word and DM uses 2. Type the values and press Enter or Tab. The word currently being read by the board is outlined: IMEM at PC and DM at ADDR. **Clear memories** sets both memories to 00.

4. Switch on the power. Press CLK to advance the board, or send clock signals from your circuit through `clock2P` (for example, using switch A from the middle connector). To put a value on ExtBus, enter it on the keypad and press ENTER. The keypad's 8 low bits are used as ExtBus.

The memories are saved with the circuit, both in the autosave and in named saves and exported files. The cable setup is saved in the same way. Older saves that don't contain memories load with all values set to 00.

**Simulation choices.** These are decisions made by WireUp, not confirmed facts about real hardware:

- **[APP CHOICE]** Registers load on the rising edge of `ck`.
- **[APP CHOICE]** `dmWr` writes the BUS into DM[ADDR] on the clock edge.
- **[APP CHOICE]** Reset also sets Cycle to 0.
- **[APP CHOICE]** Powering on sets PC, ACC, TMP and Cycle to 0, while keeping the memories. A new circuit and Clear memories set everything in the memories to 00.
- **[APP CHOICE]** If something loads from an undefined BUS on a clock edge (PC with `pcMd` set to 1, TMP, ACC through the ALU or a DM write), it receives the pseudo-random value shown on the BUS display at that moment. Only the control inputs have pull-downs; the BUS does not.
- **[APP CHOICE]** A control input between the logic thresholds counts as 0, and the Warnings panel reports it.
- **[APP CHOICE]** Cycle counts up to FF and then starts again at 00.

**Not verified.** The following details are based on our best reading of the available information, but haven't been checked against real hardware:

- **[UNVERIFIED]** The order of the 19 signals on the control ribbon. Each position shows the name of its signal. From left to right: pc_Ld, pc_Md, im2bus, addr_Md, dmRd, dmWr, aluMd_2, aluMd_1, aluMd_0, accLd, acc2bus, ext2bus, opcode_3, opcode_2, opcode_1, opcode_0, accSign, accZero, clock2P.
- **[UNVERIFIED]** The connector columns: the control ribbon at columns 3–21 and the middle connector at columns 23–42.
- **[UNVERIFIED]** The encoding of `accSign` (ACC bit 7) and `accZero` (1 when ACC is 00).
- **[UNVERIFIED]** TMP loading the BUS on every clock edge.

## How to use it

The first time you open WireUp, a short guide explains how to place parts, how the breadboard holes are connected, how to use the power and I/O board, and where to look when something goes wrong. You can open it again at any time using the **?** button at the top of the page.

1. Choose a part from the tray and click the holes on the breadboard to place it. A wire takes two clicks. You can Shift+click holes along the way to add bends. A chip takes one click, on the hole for its upper-left pin.

2. Point at a hole to see what it connects to. Click a part to select it, then press Delete to remove it. Ctrl+Z undoes a change.

3. Switch on the power using the switch on the power supply. The LEDs and displays will show what your circuit does. You can still change the circuit while the power is on, although on a real bench you should switch the power off first. You can also press the I/O board's switches and type on its keypad.

4. Check the Warnings and Connections panels to see what WireUp has detected and understand how the parts are connected.

Click a side panel's title to open or close it. WireUp remembers which panels you leave open. Even when the Warnings panel is closed, it still shows the number of warnings. The clock's time and Run/Pause button are in the side column. Its speed controls, 1 ms steps, Reset clock and relay coil-current graph are under **Advanced**, below the board.

## Running it locally

You need [Node.js](https://nodejs.org/) version 20.19 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:5173. The port is fixed because saved circuits belong to the address where the page is running.

Other commands:

```bash
npm test            # run the tests
npm run typecheck   # check the TypeScript
npm run build       # build a static site into dist/
npm run preview     # serve the built site locally
```

The built site in `dist/` uses relative paths, so it can also be served from different folders, including as a GitHub Pages project site.

## How it works

The code is split into folders, each handling a different part of WireUp:

- `src/board`: The breadboard and its connections, the I/O board and its three setups, the control ribbon and the keypad.
- `src/components`: The parts, their pins and footprints, and the logic for each chip based on its datasheet's function table. `datapath.ts` defines the simple computer board's signals, displays and ribbon.
- `src/circuit`: The parts placed on the board, undo history and the workbench (`workbench.ts`). The workbench manages the board, its parts and the I/O board setup. Switching setups, loading saves and undoing changes all go through it, so the I/O board's connectors are removed before parts are moved and attached again afterwards.
- `src/sim`: `engine.ts` calculates voltages and currents using nodal analysis, trying each LED on and off until the results are consistent. `bench.ts` handles the chips and relays around that solver. `timing.ts` handles relay delays, while `datapath.ts` contains the simple computer board's logic, signals and clock edge without modelling its electrical behaviour.
- `src/explain`: The mistake checks and connection comments, stored as data.
- `src/storage`: Browser saves, exporting and importing circuits.
- `src/ui` and `src/App.tsx`: The React interface and the clock that keeps track of time (`clockEngine.ts`). `DatapathBoard.tsx`, `MemoryEditor.tsx` and `hooks/useDatapath.ts` handle the simple computer board's display and behaviour. `src/i18n` contains the English and Greek text, with the Greek translations in `el.ts`.

A few of the decisions behind the simulator are worth explaining:

- **Chips are part of the electrical circuit.** When a chip output drives 1, it behaves like a small resistance between the output pin and the chip's own positive supply pin. When it drives 0, the resistance is between the output and ground. The simulator solves this together with the rest of the circuit. This means shorts, outputs connected to other outputs and LEDs connected to outputs are all handled by the same calculation. A chip without power doesn't drive anything.

- **A moment settles in rounds.** The simulator solves the circuit, reads every chip's inputs, changes any outputs that need to change, and solves again. It repeats this until nothing changes. After 6 rounds, only one output changes per round, chosen at random. This allows two gates racing each other to settle one way or the other, as they might on a real bench.

- **Relays are the only parts with timing.** The clock moves them after their delays. A period with no relay event counts as one "moment", and the clock updates the screen once per moment rather than on every tick.

- **Warnings, comments and messages are data.** The simulator doesn't write the text itself. The dictionaries in `src/i18n/en.ts` and `el.ts` provide the English and Greek versions.

## Known limitations

- **DC only.** The simulator calculates voltages and currents at each moment. It doesn't model capacitors, transistors or analogue waveforms.

- **Logic, not timing.** Chips follow the function tables in the datasheets listed under Sources. Latches hold their values, flip-flops load on a rising clock edge, and the RAM can be read and written. Real-chip timing isn't modelled: there are no propagation delays, setup and hold times or minimum pulse widths. For example, the 74HC4511 and 74HC573 latches and the 74HC574 flip-flops won't misread data that changes too close to their latch or clock edge. If data changes at the same moment as the edge, WireUp uses the value from just before it. Gates also switch instantly, so loops of gates either settle or are reported as never settling. A ring oscillator made only of gates can't run. Relays are the only parts with delays.

- **Fast switching on screen.** The board displays the state at the end of each screen frame. Parts that switch faster than the screen, such as a buzzing relay, may look as if they aren't moving. The time graph under Advanced shows what is actually happening.

- **Illustrative parts.** The relay, keypad, hex display and I/O board don't have datasheets behind them. Their values and behaviour are examples, not verified against real hardware. This includes the relay's coil resistance, pull-in and drop-out currents, 5 ms and 3 ms delays and footprint; its contacts, which are ideal (no resistance, bounce or current limit); the keypad's typing rules; and the I/O board's output strength and input pull-downs.

- **Simplified electrical values.** Some values are typical choices rather than values taken from a specific part's datasheet. These include the LED model (the same model is used for every colour), logic thresholds, chip output resistance, the current at which an output counts as overloaded, the supply's 5 V and overload limit, and the 220 Ω resistor (the only resistor value available).

- **Undefined inputs.** An input that is floating or sits between the logic thresholds reads as "undefined", and outputs depending on it drive nothing. There is one exception while the circuit is settling after a change: if an input is undefined only because the chip output driving it hasn't settled yet (for example, a chip that was just placed or a gate still deciding), the gate reading it keeps its previous output in the meantime. On a real chip, floating inputs are unpredictable. The datasheets say they must never be left floating.

- **Memory.** Latches (including those in the 74HC4511), flip-flops and RAM lose their contents when the power is switched off.

- **Random outcomes.** Two things are decided randomly, much like on a real bench where tiny differences between parts can affect the result. When a latch, flip-flop, 74HC4511 or RAM is powered on, its contents start at random values. When gates in a symmetrical loop (such as two inverters feeding each other) race at power-up, either one may win. This means the same board can behave differently after a reload. Everything else follows from the inputs.

- **Settle limit.** At each moment, gates have up to 40 rounds to settle. A circuit that needs more than that, such as a very deep or wide chain of gates, may be reported as never settling.

- **Relay inputs.** When a relay decides whether to move, it may use the circuit's inputs from one screen frame earlier.

- **Keypad:** `*` types E and `#` types F. Keys pressed before ENTER and any fifth digit are ignored. The keypad resets to 0000 when the power switch is turned off, but not when the overload protection cuts the power.

- **Connector positions are approximate.** The columns used by each connector haven't been checked on a real bench yet:
  - Switches + LEDs: switches 3–19, LEDs and display 45–61.
  - Keypad + hex display: keypad 3–18, middle connector 23–42, hex display 47–62.

  Parts cannot be placed in these holes, and saved circuits containing parts there are refused.

- **Mistake checks.** Checks that don't need power only look at the wires. A short through a pressed switch or relay contact is only detected when the power is on. A chip with nothing wired to it isn't checked, and floating inputs are reported only for gates whose output is in use.

- **Connection comments** only count wires and the breadboard's own strips as connections. Resistors, LEDs, switches and relay contacts don't count as joining things.

- **Simple computer board.** This is a logic model of the board, not a model of its actual chips. Its outputs drive the breadboard like the I/O board's outputs, and its control inputs are read like the I/O board's inputs, using the same example pull-down. Its own displays, LEDs and buttons have no electrical model. There are no delays inside it: on a clock edge, registers load the values from just before the edge. If your circuit clocks the board using the board's own outputs, at most 8 edges are processed per screen frame. Undo doesn't cover memory edits, and undoing a load keeps the loaded memories. The memory editor shows the current memory contents, including changes written to DM by the board.

- **Saves stay in this browser**, at this address. There is no account or cloud storage, so use Export to keep a copy. WireUp only opens its own save files.

## Sources

Pinouts, pin names and logic behaviour are based on the datasheets listed below. Each chip's info card also names its datasheet. The relay, keypad, hex display, I/O board and simple computer board don't have datasheets (see Known limitations and The simple computer board).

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

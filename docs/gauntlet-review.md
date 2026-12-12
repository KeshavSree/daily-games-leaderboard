# Gauntlet room review

I compared the rooms with the [Jackbox gallery](https://www.jackboxgames.com/games/fibbage-3) and sampled [Graeme Games’ recorded session](https://www.youtube.com/watch?v=ewTek7akgrk). Relevant moments include the prompt at 3:22, input at 3:40, reveal at 4:51, score animation at 4:56–5:03, bonus award at 15:33 and final screen at 15:47. These are design references. The controls, player instructions, timing and scoring are specific to Gauntlet. The video shows a shared screen, so the phone layout applies the same visual principles to different content.

The local review uses real components with simulated room responses. The default sample has eight players. The join page stays separate.

## 1. Room frame

1. The room code floats inside the page. Anchor it to the left edge like a broadcast identifier.
2. The fine outline misses the stacked color of the reference badge. Use two flat offset bands.
3. The logo competes with the round title. Reserve it for the lobby and finale.
4. High-contrast utility buttons pull focus. Group them in a dark strip at the right edge.
5. The code and utilities move with changing content. Give them a dedicated top rail.

Check at 1280 × 720. The code reached the edge, but the lobby logo pushed the utility strip against it and the layout still needed 753 pixels. Pass 2 separates the logo from that row.

## 2. Shared lobby

1. The utility strip meets the badge. Move the logo below the rail.
2. The room looks like a settings page. Move setup into a native dialog.
3. The player group occupies the narrow right column. Give it the whole center.
4. Eight players wrap into three rows. Use four seats per line.
5. Aligned columns feel rigid. Offset alternate rows on wide displays.
6. The extra Players heading displaces the group. Keep it for screen readers.
7. Alphabetic sorting reshuffles seats. Use arrival order before scoring.
8. The header repeats the invitation. Replace it with a short empty-state cue.
9. The lobby has no distinct host action area. Put game selection below the seats.
10. All names enter at once. Stagger their entrances by seat.

Check at 1280 × 720. All eight seats fit in two rows. The utility strip moved to the far right. The picker opened, but the options still looked like a form and the disabled action lacked contrast.

## 3. Lineup selection

1. A small popover leaves the previous scene visible. Make the selector a full stage.
2. The lobby black persists. Switch to a patterned gold field inspired by the answer screen.
3. The room identifier disappears in setup. Carry it into the top rail.
4. The centered Back button dominates. Move it to the right edge.
5. The selection heading is small pink type. Use a large cream headline on black.
6. Instructions look like a paragraph. Give them a green caption strip.
7. Unequal widths make choices hard to scan. Set a uniform tile width.
8. Names have little weight. Use uppercase, heavy lettering.
9. Selection relies on a small plus. Give chosen tiles a dark ground with an order number.
10. A dim action gives no hint about missing players. Give it a legible waiting state.

Check. Selecting Krillion then Animillion displayed 1 and 2. The global primary-button rule forced dark text onto a dark surface. This needs a separate control class. The countdown before pass 4 measured 970 pixels tall.

## 4. Countdown title scene

1. The countdown repeats the play layout. Give setup its own scene.
2. The category reference uses scenery behind type. Draw a wide landscape for Gauntlet.
3. The left-aligned panel restricts the headline. Center the current game.
4. A thick card competes with the type. Remove it.
5. The title fills only half a row. Scale it to the viewport.
6. A small black tile encloses the clock. Put the time directly into the scene.
7. Continuous standings compete with the main event. Move them into a disclosure during play.
8. The persistent lineup reads like navigation. Reduce it to the game sequence.
9. The host buttons live in a separate panel. Put them below the focus area.
10. Earlier results crowd the active game. Group them below a single history label.

Check. The picker now shows a cream label on black. The desktop countdown shows the entire title but a long status row wraps, pushing history out of view. The unstyled playing state measures 980 pixels and needs a dedicated treatment.

## 5. Play and player indicators

1. Replace the plain background with a low-contrast repeating print.
2. Remove the large corner tracks competing with the prompt.
3. A negative inset obscures the sequence. Reset it for the full-width band.
4. Reserve high-contrast serif for setup. Use bold sans for gameplay.
5. Make the thin static green rule a live time bar like the input sequence at 3:40.
6. Move the detached clock into that bar.
7. Turn the vertical status table into a row of seat markers.
8. Use a hollow ring for a waiting seat and its own symbol for active seats.
9. Use a visible check on completed seats, retaining the status text.
10. Keep the total board and history within reach by tightening the secondary actions.

Check. At 1280 × 720, the full eight-seat host display fits without scrolling. The 390-pixel player view still needs 918 pixels vertically, and the instructions reach the screen edges.

## 6. Player controller

1. A name block interrupts the room rail. Put the player identity in a centered subline.
2. Two paragraphs sit ahead of the actions. Group each action with its reason.
3. Equal button styles obscure order. Number the steps.
4. Plain controls lack the cream choice-tile language. Add matching inset edges.
5. The sharing disclosure touches both edges. Limit its measure and retain the privacy detail.
6. The live preview is unaligned. Center it under sharing.
7. An accepted score looks like ordinary text. Emphasize it in a result strip.
8. A submitted seat repeats two lines of text. Shorten the status to Scored.
9. No indicator distinguishes your seat. Underline your own name.
10. A closed round without a score uses the same treatment as active play. Give it a distinct waiting caption.

Check at 390 × 844. Both actions, the privacy message, eight seats and both secondary controls fit at 844 pixels. The next screen, with round and cumulative scores stacked, measured 1,603 pixels.

## 7. Reveal

1. The result has no clear subject. Center the winning score.
2. Use a dark prompt strip naming the game in place of an oversized category heading.
3. Restore the green seam from the reveal reference.
4. Use a warm layered orange result face.
5. Give each top scorer a tilted name slip.
6. Show multiple winners on equal terms and use the same award for tied placements.
7. Show points separately from the game score.
8. Replace the full player list with a switch to the detailed board.
9. Collapse the next-round settings into a horizontal host bar.
10. Remove the duplicate Up next heading and let the action name the next game.

Check. The reveal puts Inez, 493 and +8 points in a single focal area. All scores opens separately but currently displays only totals in a narrow list. The standings need game scores, ranks and a new layout.

## 8. Between-round scoring

1. The score page stays brown. Switch to cream as the captured score transition does.
2. The title is centered inside a narrow panel. Place a red serif heading above the rows.
3. The list wastes horizontal space. Give it a wide stage.
4. Dashed separators interrupt reading. Replace them with continuous color bands.
5. The reference carries details on dark tags. Use those for formatted game scores.
6. The current result lacks placement after the split. Include each round rank.
7. The award is missing. Restore a separate earned-points column.
8. Totals mix with names. Right-align totals with tabular numerals.
9. Rows appear via the same pop. Sweep the bands in sequentially.
10. The settings expand on the score page. Preserve one compact host row and an exit back to the reveal.

Check at 1280 × 720. The eight ranked bands and controls fit, but inherited global table styles made names small and numbers faint. The original final view also extended below the viewport at 1,035 pixels.

## 9. Winner scene

1. The finale repeats the dark lobby. Switch to a cream field.
2. Remove the generic rails behind the winner. Draw a curling floral print.
3. Move the brand into the winner area.
4. Give the leading player an explicit winner title.
5. Show the first-place emblem above the winning name.
6. Highlight all tied leaders and avoid declaring a winner without points.
7. Place the standings beside the winner on wide screens.
8. Turn the tall boxed list into compact color tickets.
9. Keep the final numbers and names in dark ink, also fixing inherited table colors on the scores page.
10. Show the final room action as an exit instead of offering a stale join link.

Check. The full winner and eight results fit at 1280 × 720. Scores now use dark numerals at the intended size. At 360 pixels, long names wrap correctly, but the host actions stack into three rows. The flower also overlaps the logo at desktop width.

## 10. Motion, scale and edge cases

1. A circular wipe ignores the band movement at 4:56. Sweep parallel strips out with staggered timing.
2. The category arrives with a generic scale effect. Give the headline a slow vertical entrance.
3. The input panel grows from the center. Introduce the dark band from the side.
4. Answers all appear at once. Deal the game choices into place in order.
5. The decorative tracks behind the reveal are static. Draw them in behind the award.
6. The finale graphic intersects the logo. Shift the print to the edge and animate it independently.
7. The last two seats repeat shapes. Supply two more distinct silhouettes for an eight-seat room.
8. Narrow score controls form a tall stack. Fit play time and both actions in a compact grid.
9. The edge controls lose feedback on mobile. Indicate link copying with a check and a spoken confirmation.
10. Tiny long-name rows and large lobbies disrupt the stage. Adjust small-screen type and add a compact high-capacity layout.

Check. I confirmed the stripe transition in the Next.js app, tested 24 seats, and inspected the winner illustration after moving it. The first 360-pixel pass left End Gauntlet on its own line. After correcting its grid placement, the long-name board, next-game controls and history fit at 360 × 780. Longer lists and multiple long names can still require vertical scrolling.

## Verification

The local Next.js session used separate host and player tabs. I created a room, joined by invite, selected Krillion, started the countdown, toggled the live feed panel, observed both tabs in play, revealed an empty round, opened the board, and ended the game. Both tabs reached final standings with no winner. I checked the populated standings and awards with simulated scores. I did not share a real external tab or test OCR against a live game in this review.

All 38 existing tests passed, as did TypeScript and the Git whitespace check. The stripes, individual illustrations and motion timings are original to Gauntlet.

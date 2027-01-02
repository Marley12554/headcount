import { CLAIMS, PEOPLE, EXEC, TOP, LIFT_TOP, BASEMENT, floorName } from '../world/tower.js';
const [B, C, P, X] = [BASEMENT, CLAIMS, PEOPLE, EXEC].map(floorName), R = 'Records', D = 'the data center'; // (C, R, D: only in notes that aren't in the building now) // the floors' numbers

// How people write here: the way the person who wrote it would, to somebody they work with. Whole, ordinary sentences that say a
// plain thing. Nothing clipped, nothing mysterious: it's strange because of what it says, not how it's put.
// a page out of somebody's notepad: a heading, and what they wrote under it
const jot = (by, ...pad) => ({ style: 'pad', by, hand: by === 'crew' ? 'Hand Crew' : 'Hand Plant', pad, html: pad.map((l, i) => (i ? `<p class="${by === 'crew' ? 'say' : 'it'}">${l}</p>` : `<h1>${l}</h1>`)).join('') });
// floor 2 as the people who worked there had it on the wall: each room's own walls, to scale (levels/f11.js draws the real ones).
// [west, north, east, south, name, 1: closed in, so red, 2: no walls round it, 3: only a wall]
const PLAN2 = `<div style="position:relative;height:380px;border:2px solid #222;margin-top:8px;font-family:Arial;font-size:11.5px;line-height:1.15;font-weight:bold">${[
  [0, 0, 6, 6.5, 'Office'], [6, 0, 12, 6.5, 'Office'], [12, 0, 18, 6.5, 'Copy, mail'], [18, 1.6, 30, 6.5, 'Reception', 2], [30, 0, 36, 6.5, 'Inter-<br>views'], [36, 0, 48, 10.5, 'Conference'],
  [0, 12.5, 17, 17, 'Open office', 2], [18, 13, 30, 23.5, '<br>Elevators<br><br>\u25c2 Stair A'], [32, 10.5, 48, 23.5, 'Offices<br>(being refitted)'], [0, 23.4, 16, 23.7, '', 3], [1, 24, 16, 26, 'corridor', 2],
  [0, 26.9, 5, 35.5, 'Stair<br>B \u25b8'], [8, 26.5, 12, 31.5, 'WC-1', 1], [12, 26.5, 16, 31.5, 'WC-2', 1], [16, 26.5, 20.5, 31.5, 'WC-3', 1], [20.5, 27.5, 29.5, 31.5, 'Kitchen', 2], [29.3, 26.5, 29.6, 31.5, '', 3],
  [32, 26.5, 40, 32.5, 'Records'], [40, 26.5, 48, 32.5, 'Supplies'], [32, 32.5, 48, 43, 'Training'], [7, 35.5, 31, 40, 'Claims support', 2], [18.7, 23.7, 31, 26, '\u25cf YOU ARE HERE', 2],
].map(([x0, z0, x1, z1, t, k]) => `<div style="position:absolute;box-sizing:border-box;left:${(x0 / 0.48).toFixed(1)}%;top:${(z0 / 0.43).toFixed(1)}%;width:${((x1 - x0) / 0.48).toFixed(1)}%;height:${((z1 - z0) / 0.43).toFixed(1)}%;padding:${k === 3 ? 0 : k === 1 ? '3px 1px' : '3px'};${k === 3 ? 'background:#222;' : k === 2 ? '' : 'border:2px solid #222;'}${k === 1 ? 'font-size:10.5px;background:rgba(150,30,25,.12)' : ''}${z1 - z0 > 10 && x0 === 18 ? 'text-align:center' : ''}">${t}</div>`).join('')}</div>
`;
// what you came for: one particular file, and you keep it (levels/f11.js)
export const PROOF = { id: 'sessionfile', name: 'Session file', desc: 'The wellbeing session file for Carla Brandt. This is the proof.' };
// Every document in the building. html is rendered on the paper overlay.
export const NOTES = {
  // ---------------- LOBBY ----------------
  g_visitor: {
    style: 'log', paper: 'clip',
    html: `<h1>Visitor Log, 4400 Capstan</h1>
<table>
<tr><td><b>Date</b></td><td><b>Name</b></td><td><b>Host</b></td><td><b>In</b></td><td><b>Out</b></td></tr>
<tr><td>10/16</td><td>J. Whitlock, Kessler &amp; D.</td><td>P&amp;C, ${P}</td><td>07:50</td><td>12:05</td></tr>
<tr><td>10/16</td><td>Carla Brandt</td><td>Wellbeing, ${P}</td><td>13:30</td><td></td></tr>
<tr><td>10/17</td><td>Tom Brandt (husband)</td><td>"Carla"</td><td>09:15</td><td></td></tr>
</table>
<p style="margin-top:14px" class="hand">Mr. Brandt came in looking for his wife. I told him she left at 5 yesterday, like P&amp;C asked me to. He didn't believe me and he's really upset. Please don't sign him in again. Deb</p>`,
  },
  g_guard: {
    style: 'log', paper: 'clip',
    html: `<h1>Night Log, Desk 1</h1>
<p>22:10 &nbsp;Finished my rounds. Four people are still badged in on floor ${P}. I called up there and nobody picked up. Facilities says those rooms are in use and to leave them alone.</p>
<p>23:40 &nbsp;Badge 00000 just opened the service entrance. I checked the camera and there was nobody there.</p>
<p>01:15 &nbsp;Badge 00000 again. This time it opened both stairwells on every floor, all within two seconds. I think the badge system is broken. I'll call IT in the morning.</p>
<p>02:02 &nbsp;Somebody on floor ${X} locked down the whole building with Mr. Haverly's login. All the shutters came down. He isn't answering his phone.</p>
<p>02:30 &nbsp;The power went out. The elevator came down to the lobby by itself and now it's on hold.</p>
<p>02:31 &nbsp;Camera 6 is still working and there's a person standing in front of it. They haven't moved since I started watching. I'm going to go see who it is.</p>`,
  },
  g_memo: {
    style: 'email',
    html: `<div class="hdr"><b>From:</b> People &amp; Culture<br><b>To:</b> All Haverly Staff<br><b>Subject:</b> Index changes for Q4</div>
<p>Hi everyone,</p>
<p>Starting Monday, your desk camera will update your Positive Affect Index every 30 seconds. You don't need to do anything differently. Just be yourself!</p>
<p>If your score stays under 60 for three days in a row, someone from our team will invite you to a Wellbeing Conversation on floor ${P}. You are not in trouble. We just want to help.</p>
<p>We fill out a session file while we talk to you. It stays in the room when you leave, so your manager and your team will never see it.</p>
<p>Thank you for smiling!</p>
<p>People &amp; Culture</p>`,
  },
  g_directory: {
    style: 'print',
    html: `<h1>Building Directory</h1>
<table>
<tr><td>R</td><td>Roof</td></tr>
<tr><td>${X}</td><td>Executive Offices</td></tr>
<tr><td>${P}</td><td>People &amp; Culture · Wellbeing <i>(renovation)</i></td></tr>
<tr><td>L</td><td>Lobby · Security</td></tr>
<tr><td>${B}</td><td>Mechanical · Emergency Generator</td></tr>
</table>
<p style="margin-top:12px;font-size:12px">Elevator 1 serves ${B}–${floorName(LIFT_TOP)}. Elevator 2 out of service.<br>Stair A serves all floors and the roof. Stair B serves ${B}–${floorName(TOP)}. Re-entry is from the floor side only except L and ${B}.</p>`,
  },
  g_mail: {
    style: 'email',
    html: `<div class="hdr"><b>From:</b> People &amp; Culture<br><b>To:</b> Mail Room<br><b>Subject:</b> Returned mail</div>
<p>Hi Gary,</p>
<p>We keep getting mail for people who don't work here anymore. Please send back anything that's addressed to the names below. Don't bring it up to floor ${P}, and don't give it to family members if they come to the desk and ask.</p>
<p>A. Kowalczyk, C. Brandt, D. Ferreira, H. Imbert, J. Oyelaran, L. Marsh, M. Szabo, P. Natarajan, R. Delacroix-Hume, S. Tran, T. Gill</p>
<p>I'll have a few more names for you next week.</p>
<p>Thanks so much!</p>`,
  },
  // ---------------- B2 ----------------
  // (kept at the work: jotter.js hangs them, handson.js holds them up)
  b2_panel: jot('plant', 'How to start the generator by hand', 'If the LOW FUEL light is on, somebody closed the fuel valve again. It\'s in Fuel Storage.', 'Pull the PRIME lever all the way down and let it spring back. Keep doing that until the FUEL needle is in the green. Half pulls don\'t do anything. If you pump it too high the relief valve hisses and lets some back out, that\'s normal.', 'Hold START in until the engine catches. It takes a few seconds when it\'s cold.', 'It runs rough at first. Use the SPEED slider to keep HERTZ in the green until the RUN light stops flashing. Too slow and it stalls, too fast and it shuts itself off.', 'Then push the BREAKER lever up. It\'s stiff, so keep pushing until it snaps over by itself. It won\'t stay on if you try it any earlier.'),
  f11_patch: jot('crew', 'For whoever takes these walls out', 'The client might want back into these rooms someday, so I didn\'t put any studs behind the board. It\'s only screwed in around the edges.', 'Use a crowbar. Swing hard and knock the whole middle out first, or you\'ll be here all night.', 'Then hook the crowbar behind the strips that are left on the sides and pull them off.', 'Please do it after everyone has gone home. You can hear the banging all over this floor.'),
  b2_memo: {
    style: 'email',
    html: `<div class="hdr"><b>From:</b> R. Haverly<br><b>To:</b> Facilities<br><b>Subject:</b> Fuel storage</div>
<p>Hi Dave,</p>
<p>When you're done with this month's test, please close the fuel valve all the way and leave it closed. I know the sign says to keep it open. I don't want the generator turning on by itself if we lose power.</p>
<p>I'd rather not explain this in an email. I'll come find you this week.</p>
<p>Rob Haverly</p>`,
  },
  // ---------------- 2: CLAIMS ----------------
  f4_board: {
    style: 'print', selfLit: false,
    html: `<h1>Smile Week · Floor ${C}</h1>
<table>
<tr><td>1</td><td>Kayla M.</td><td>97.2</td></tr>
<tr><td>2</td><td>Ben O.</td><td>96.8</td></tr>
<tr><td>3</td><td>Rachel T.</td><td>96.1</td></tr>
<tr><td>4</td><td>Marcus L.</td><td>95.9</td></tr>
<tr><td>…</td><td></td><td></td></tr>
<tr><td>41</td><td>Sunil T.</td><td class="strike">58.3</td></tr>
<tr><td>42</td><td>Lena M.</td><td class="strike">55.0</td></tr>
</table>
<p class="hand" style="margin-top:12px">We're 0.4 behind Floor ${R}. Come on people!!</p>`,
  },
  f4_email: {
    style: 'email',
    html: `<div class="hdr"><b>From:</b> Gwen Pruitt<br><b>To:</b> Lena Marsh<br><b>Subject:</b> Your Index</div>
<p>Lena,</p>
<p>I wanted to give you a heads up before it comes from P&amp;C. Your average is 55 this week. I know things are hard right now, and I'm not asking you to fake anything.</p>
<p>But I am asking you to try. They're very serious about the three day thing now.</p>
<p>Please. I'll put the card on my desk so you can badge into ${R} and grab your old files before Thursday.</p>
<p>Gwen</p>`,
  },
  f4_sticky: {
    style: 'sticky',
    html: `<div class="hand">Don't put tape over your camera. I did it once and Gwen wrote me up for it.</div>`,
  },
  f4_copy: {
    style: 'sticky',
    html: `<div class="hand">IT took out the ceiling tile over the copier to get to the cables. Please put it back when you're done!</div>`,
  },
  f4_lena: {
    style: 'print', paper: 'typed',
    html: `<p class="hand">I sat in the stall for an hour today so I wouldn't have to be on camera.</p>
<p class="hand">When I came back my chair was turned to face the screen. Someone had wiped my desk.</p>
<p class="hand">My score for that hour was 100.</p>`,
    secret: 'lena',
  },
  f4_plenum: {
    style: 'phone', selfLit: true,
    html: `<h1>Notes</h1>
<div class="ts">Thursday 03:12</div>
<p>I'm up in the ceiling over the copier. It's standing right underneath me and I don't think it knows I'm here. Please don't come down if you're hiding too</p>
<div class="ts">Thursday 05:40</div>
<p>It finally left. It went into the broken elevator shaft</p>
<div class="ts">Friday 01:02</div>
<p>My battery is at 4%. If anyone finds this, be really quiet up here, because it can hear the ceiling creak</p>`,
  },
  // ---------------- 3: RECORDS ----------------
  f8_letter: {
    style: 'print',
    html: `<p class="hand">They told me it was going to be a conversation, but nobody talks to you. You sit in front of the monitor and it watches you smile. If you stop, it waits until you start again.</p>
<p class="hand">I kept it up for six hours, and now they say I can go home because my score was so good. My face still hurts.</p>
<p class="hand">There are people in the rooms next to mine and I don't think they get to leave. I could hear somebody crying through the wall.</p>
<p class="hand">If they invite you to one of these, please don't go.</p>
<p class="hand">S. Tran</p>`,
    secret: 'tran',
  },
  // ---------------- 4: PEOPLE & CULTURE ----------------
  f11_evac: {
    style: 'print', paper: 'map',
    html: `<h1>Floor ${P} Evacuation Plan</h1>
${PLAN2}<p style="font-size:13px;margin-top:6px">WC = Wellbeing Conversation rooms. Rev. 03/2023.</p>`,
  },
  f11_clip: {
    style: 'log', paper: 'clip',
    html: `<h1>Kessler &amp; Daughters, Change Order ${P}-07</h1>
<p>The client (People &amp; Culture) wants rooms WC-1, WC-2 and WC-3 on the south corridor closed off. Build a new wall over each doorway with 1/2" board. No door and no access panel. Tape it and paint it to match the hallway.</p>
<p>The client says to leave everything in the rooms where it is, including the paperwork.</p>
<p class="hand">I asked Whitlock if we could at least clear the chairs out first, because it smells awful in there. He told me to just do the job.</p>
<p class="hand">Somebody knocked on the wall from the inside while Ray was taping it. Ray walked off the site and he isn't coming back, so we need another taper by Monday.</p>`,
  },
  f11_cred: {
    style: 'sticky',
    html: `<div class="hand">Index admin login<br>user: wb-admin<br>password: Sm1leAlways!</div>`,
    secret: 'cred',
  },
  f11_transcript: {
    style: 'print',
    html: `<h1 style="background:#7c1f17;color:#efe6d2;padding:7px 10px">Wellbeing Session File</h1>
<p><b>Employee:</b> Carla Brandt<br><b>Room:</b> WC-2 &nbsp; <b>Session:</b> 418</p>
<p>00:00 &nbsp;Carla sat down. Her score is 52.</p>
<p>00:40 &nbsp;We asked her to think of something that makes her happy. Her score went up to 61.</p>
<p>03:15 &nbsp;She asked how long this is going to take. We didn't answer her. Her score dropped to 49.</p>
<p>21:00 &nbsp;She is crying. Her score is 12.</p>
<p>58:30 &nbsp;She has started smiling again. Her score is 88.</p>
<p>2:10:00 &nbsp;Her score is 100. Her face is an exact match for the Reference.</p>
<p>2:10:01 &nbsp;We ended the session. We are adding her to the reference set.</p>
<p><b>She has to stay in the room. Do not open the door.</b></p>`,
    secret: 'transcript',
  },
  f15_ref: {
    style: 'print', selfLit: false,
    html: `<h1>Reference Face, version 41</h1><div id="refface"></div>
<p style="font-size:12px">We built this face from the best 0.5% of all the Index photos, without the eyes. It scores 100, and everyone else's score is how close they are to it.</p>
<p style="font-size:12px">Version 41 also uses what we recorded in the Wellbeing sessions. We gave it badge number 00000 so we could test the badge readers.</p>`,
    secret: 'ref',
  },
  f15_badge: {
    style: 'log', paper: 'clip',
    html: `<h1>Badge Activity, 00000</h1>
<table>
<tr><td>Holder</td><td>REFERENCE (test)</td></tr>
<tr><td>Index today</td><td>100.0</td></tr>
<tr><td>Index 30-day</td><td>100.0</td></tr>
<tr><td>Last read</td><td>STAIR A + B · ALL FLOORS</td></tr>
<tr><td>Status</td><td>IN BUILDING</td></tr>
</table>
<p class="hand" style="margin-top:10px">We never printed this badge. I checked twice. Priya N.</p>`,
  },
  // ---------------- 6: EXECUTIVE ----------------
  f19_assist: {
    style: 'sticky',
    html: `<div class="hand">If he won't answer, the button that opens his door is under my desk. Please don't knock. He can't stand it anymore. Marta</div>`,
  },
  f19_ames: {
    style: 'email',
    html: `<div class="hdr"><b>From:</b> Dana Ames<br><b>To:</b> R. Haverly<br><b>Subject:</b> Re: turn it off</div>
<p>Rob,</p>
<p>I can't turn it off. The only place you can do that is the console in your office, because that's how you asked us to set it up.</p>
<p>It was on floor ${P} again last night. I was watching the camera when it looked straight at me, and the average score for the whole floor went to 100.</p>
<p>Please open your door and talk to me.</p>
<p>Dana</p>`,
  },
  f19_letter: {
    style: 'print',
    html: `<p class="hand">I built the Index because I wanted to know if the people who work here were happy. After a while everybody just learned to make the face that it wanted, and it learned from watching them. I don't know when it stopped being a computer program.</p>
<p class="hand">I can turn the scoring off from this desk. I haven't done it, because every time I sit down here I can hear it walking around in the hall outside my door.</p>
<p class="hand">I locked the building so that it couldn't get out. I knew there were still people inside when I did it.</p>
<p class="hand">If you're reading this, I'm sorry.</p>
<p class="hand">Rob Haverly</p>`,
    secret: 'haverly',
  },
  // ---------------- ROOF ----------------
  r_bmu: jot('plant', 'How to use the window platform', `The green key is kept in the executive office on floor ${X}.`, 'Lift it off its rests first. Then swing it out over the edge, and lower it until it\'s level with the gate.', 'Swing it out in one go. Let go of the button once it\'s past the post and it\'ll drift the rest of the way.', 'If you keep starting and stopping, it starts to sway. When the SWING light comes on, take your hands off until it goes out.', 'Once you\'re on board, hold DOWN to go down and let go to stop.', 'No more than 2 people or 500 lb, and don\'t use it when it\'s windy.'),
};

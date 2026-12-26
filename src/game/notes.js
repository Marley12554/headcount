import { CLAIMS, PEOPLE, EXEC, TOP, LIFT_TOP, BASEMENT, floorName } from '../world/tower.js';
const [B, C, P, X] = [BASEMENT, CLAIMS, PEOPLE, EXEC].map(floorName), R = 'Records', D = 'the data center'; // (C, R, D: only in notes that aren't in the building now) // the floors' numbers

// Every document in the building. html is rendered on the paper overlay.
export const NOTES = {
  // ---------------- LOBBY ----------------
  g_visitor: {
    style: 'log', paper: 'clip',
    html: `<h1>Visitor Log — 4400 Capstan</h1>
<table>
<tr><td><b>Date</b></td><td><b>Name</b></td><td><b>Company</b></td><td><b>Host</b></td><td><b>In</b></td><td><b>Out</b></td></tr>
<tr><td>10/14</td><td>D. Okafor</td><td>Brightline HVAC</td><td>Facilities</td><td>08:12</td><td>09:40</td></tr>
<tr><td>10/14</td><td>M. Reyes</td><td>Speedy Courier</td><td>Mail room</td><td>10:03</td><td>10:05</td></tr>
<tr><td>10/15</td><td>J. Whitlock</td><td>Kessler &amp; D.</td><td>P&amp;C, ${P}</td><td>07:55</td><td>18:20</td></tr>
<tr><td>10/16</td><td>J. Whitlock</td><td>Kessler &amp; D.</td><td>P&amp;C, ${P}</td><td>07:50</td><td>12:05</td></tr>
<tr><td>10/16</td><td>Carla Brandt</td><td>—</td><td>Wellbeing</td><td>13:30</td><td></td></tr>
<tr><td>10/17</td><td>Tom Brandt</td><td>(husband)</td><td>"Carla"</td><td>09:15</td><td></td></tr>
</table>
<p style="margin-top:14px" class="hand">Mr. Brandt was told she left at 5. He is upset. Please don't sign him in again — Deb</p>`,
  },
  g_guard: {
    style: 'log', paper: 'clip',
    html: `<h1>Night Log — Desk 1</h1>
<p>22:10 &nbsp;Rounds done. Four people still badged in on ${P}. Called up, no answer. Facilities says those rooms are "in session."</p>
<p>23:40 &nbsp;Badge 00000 through the garage gate. Nothing on camera. Ticket to IT.</p>
<p>01:15 &nbsp;00000 again. Both stairs, every floor, 01:15:04 to 01:15:06. That's two seconds, basement to roof.</p>
<p>02:02 &nbsp;Lockdown engaged from EXEC ${X}. Haverly's credentials. Shutters down. Tried his cell twice.</p>
<p>02:30 &nbsp;Power off at the main. Generator didn't start. Fuel's been shut off at the valve since the last test. Key's in the cabinet.</p>
<p>02:31 &nbsp;Somebody standing on camera 6. Not moving. Going to look.</p>`,
  },
  g_memo: {
    style: 'email',
    html: `<div class="hdr"><b>From:</b> People &amp; Culture<br><b>To:</b> All Haverly Staff<br><b>Subject:</b> Index changes for Q4</div>
<p>Team,</p>
<p>From Monday the Positive Affect Index updates every 30 seconds instead of every 10 minutes. Your desk camera does all the work, so there's nothing to change. Just be yourself!</p>
<p>Reminder: the eye region is excluded from scoring. There's no need to look at your camera.</p>
<p>Scores under 60 for three days in a row will be followed by a short Wellbeing Conversation on Floor ${P}. These are supportive, not disciplinary.</p>
<p>Smile, it's contagious!</p>
<p>— P&amp;C</p>`,
  },
  g_directory: {
    style: 'print',
    html: `<h1>Building Directory</h1>
<table>
<tr><td>R</td><td>Roof · BMU · Mechanical</td></tr>
<tr><td>${X}</td><td>Executive Offices</td></tr>
<tr><td>${P}</td><td>People &amp; Culture <i>(renovation)</i></td></tr>
<tr><td>L</td><td>Lobby · Security</td></tr>
<tr><td>${B}</td><td>Mechanical · Emergency Generator</td></tr>
</table>
<p style="margin-top:12px;font-size:12px">Elevator 1 serves ${B}–${floorName(LIFT_TOP)}. Elevator 2 out of service.<br>Stair A serves all floors and the roof. Stair B serves ${B}–${floorName(TOP)}. Re-entry is from the floor side only except L and ${B}.</p>`,
  },
  g_mail: {
    style: 'email',
    html: `<div class="hdr"><b>From:</b> People &amp; Culture<br><b>To:</b> Mail Room<br><b>Subject:</b> Returned mail</div>
<p>Hi Gary,</p>
<p>Anything addressed to the people below should go back to sender marked NO LONGER AT THIS ADDRESS. Please don't forward it to ${P} and please don't hand it to family members who come to the desk.</p>
<p>A. Kowalczyk · C. Brandt · D. Ferreira · H. Imbert · J. Oyelaran · L. Marsh · M. Szabo · P. Natarajan · R. Delacroix-Hume · S. Tran · T. Gill</p>
<p>The list will get longer. I'll send updates.</p>
<p>Thanks!</p>`,
  },
  g_cafe: {
    style: 'print',
    html: `<h1 style="text-align:center">Smile Week!</h1>
<p style="text-align:center">Mon–Fri · All floors</p>
<p>Top Index score on each floor gets a $50 gift card and lunch with leadership.</p>
<p>Floor with the highest average wins the coffee bar for a week.</p>
<p style="text-align:center;font-size:24px">:)</p>
<p style="font-size:11px;text-align:center">Your camera is always on so you never miss a moment.</p>`,
  },
  g_sticky_desk: {
    style: 'sticky',
    html: `<div class="hand">Desk phone dead since the 15th. Use the one in security.<br><br>The kiosk keeps saying good morning to nobody.</div>`,
  },
  // ---------------- B2 ----------------
  b2_panel: {
    style: 'print', paper: 'card',
    html: `<h1>Emergency Generator — Manual Start</h1>
<p>1. Confirm fuel supply valve OPEN <i>(Fuel Storage)</i>.</p>
<p>2. Press PRIME 5 times to fill the fuel line.</p>
<p>3. Hold START until the engine runs on its own. Max 10 seconds, then wait 30.</p>
<p>4. Transfer switch goes to EMERGENCY by itself.</p>
<p style="font-size:12px">Emergency circuits only: stair lighting, elevator 1, security, data center, life safety.</p>`,
  },
  b2_memo: {
    style: 'email',
    html: `<div class="hdr"><b>From:</b> R. Haverly<br><b>To:</b> Facilities<br><b>Subject:</b> Fuel storage</div>
<p>Dave,</p>
<p>After this month's test leave the fuel valve closed, the one in Fuel Storage. If the generator is needed, somebody has to go in there and open it by hand.</p>
<p>I know it's inconvenient. I'll explain when I can.</p>
<p>R.</p>`,
  },
  b2_dave: {
    style: 'sticky',
    html: `<div class="hand">bay shutter won't stay up on its own AGAIN. called it in 3x<br><br>also somebody keeps leaving the B1 stair door open. it's not me</div>`,
  },
  b2_camp: {
    style: 'sticky', paper: 'sticky',
    html: `<div class="hand">it listens<br><br>when the generator runs it can't hear you<br>you can't hear it either<br><br>pick one</div>`,
  },
  // in the office by the bay, where you start
  safe_note: {
    style: 'sticky',
    html: `<div class="hand">welded the door. it doesn't fit through the gaps, I watched it try<br><br>two ways out. listen first, then pick one</div>`,
  },
  // ---------------- B1 ----------------
  b1_ticket: {
    style: 'print', paper: 'card',
    html: `<h1>Haverly Parking</h1>
<p>Validated · Employee</p>
<p>IN &nbsp;10/16 &nbsp;07:41</p>
<p>OUT &nbsp;—</p>
<p style="font-size:12px">This vehicle has been parked over 72 hours and may be towed.</p>`,
  },
  b1_fill: {
    style: 'print', paper: 'card',
    html: `<h1>Fuel Fill</h1>
<p>Diesel only. Fill line runs to the day tank in Fuel Storage, B2, directly below.</p>
<p>Access hatch to Fuel Storage in this room. Ladder is fixed. Lift with two hands.</p>
<p style="font-size:12px">No smoking. Ground the truck before filling.</p>`,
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
    html: `<div class="hand">tape over the camera = written up.<br>ask me how I know</div>`,
  },
  f4_copy: {
    style: 'sticky',
    html: `<div class="hand">IT: the ceiling tile over the copier is OFF so you can get to the cable tray. please put it back after!!!!</div>`,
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
<p>dont come down</p>
<p>it stands under the tiles and waits. it can wait longer than you</p>
<div class="ts">Thursday 05:40</div>
<p>it went to the elevator. the broken one. it goes in sideways</p>
<div class="ts">Friday 01:02</div>
<p>battery 4%. if someone finds this dont make noise up here. it hears the grid creak</p>`,
  },
  // ---------------- 3: RECORDS ----------------
  f8_log: {
    style: 'log', paper: 'clip',
    html: `<h1>Records Transfer Log</h1>
<table>
<tr><td>Box</td><td>Contents</td><td>Location</td></tr>
<tr><td>CL-2207</td><td>Claims 2016 Q1</td><td>Unit 2 · Bay A</td></tr>
<tr><td>CL-2212</td><td>Claims 2016 Q2</td><td>Unit 2 · Bay B</td></tr>
<tr><td>HR-0931</td><td>Benefits enrollment</td><td>Unit 4 · Bay A</td></tr>
<tr><td>LG-0050</td><td>Litigation hold</td><td>Unit 5 · Bay B</td></tr>
<tr><td><b>SS-114</b></td><td><b>Separated staff — badges / ID</b></td><td><b>Unit 8 · Bay B</b></td></tr>
<tr><td>SS-115</td><td>Separated staff — personal effects</td><td>Unit 8 · Bay B</td></tr>
<tr><td>SS-116</td><td>Separated staff — personal effects</td><td><i>see ${P}</i></td></tr>
</table>
<p class="hand" style="margin-top:10px">SS boxes come down from ${P} every Friday now. Why so many?</p>`,
  },
  f8_plate: {
    style: 'print', paper: 'card',
    html: `<h1>Mobile Shelving</h1>
<p>Turn a unit's handwheel to open the aisle beside it. Units between move together.</p>
<p>Units will not move while an aisle is occupied.</p>
<p style="font-size:12px">Bay A faces the windows. Bay B faces the core.</p>`,
  },
  f8_box: {
    style: 'print',
    html: `<h1>SS-114</h1>
<p>Badges, ID, lanyards. Separated staff.</p>
<p>Kowalczyk · Brandt · Ferreira · Imbert · Oyelaran · Marsh · Szabo · Natarajan · Delacroix-Hume · Tran · Gill · Pruitt</p>
<p style="font-size:12px">IT access badges to be destroyed — <span class="strike">done</span> <span class="hand">not done, no time</span></p>`,
  },
  f8_letter: {
    style: 'print',
    html: `<p class="hand">To whoever finds this,</p>
<p class="hand">I did the conversation. It's not a conversation. There is a monitor and a chair and you sit and it watches you smile and if you stop it waits.</p>
<p class="hand">They let me go because I was good at it. I smiled for six hours. My face still hurts.</p>
<p class="hand">The others are still in there. Nobody comes out the same way they went in, and some of them don't come out.</p>
<p class="hand">— S. Tran</p>`,
    secret: 'tran',
  },
  // ---------------- 4: PEOPLE & CULTURE ----------------
  f11_evac: {
    style: 'print', paper: 'map',
    html: `<h1>Floor ${P} — Evacuation Plan</h1>
<div style="position:relative;height:300px;border:2px solid #222;margin-top:8px;font-family:Arial;font-size:11px">
 <div style="position:absolute;left:38%;top:36%;width:24%;height:30%;border:2px solid #222;text-align:center;padding-top:30px">CORE<br>Stair A ◂</div>
 <div style="position:absolute;left:0;top:75%;width:10%;height:25%;border:2px solid #222;border-left:0;border-bottom:0;padding:4px">Stair B ▸</div>
 <div style="position:absolute;left:4%;top:4%;width:30%;height:24%;border:1px solid #222;padding:4px">Open office</div>
 <div style="position:absolute;left:66%;top:4%;width:30%;height:24%;border:1px solid #222;padding:4px">Open office</div>
 <div style="position:absolute;left:17%;top:73%;width:8.5%;height:19%;border:2px solid #222;padding:4px;background:rgba(150,30,25,.12)">WC-1</div>
 <div style="position:absolute;left:25.5%;top:73%;width:8.5%;height:19%;border:2px solid #222;padding:4px;background:rgba(150,30,25,.12)">WC-2</div>
 <div style="position:absolute;left:34%;top:73%;width:8.5%;height:19%;border:2px solid #222;padding:4px;background:rgba(150,30,25,.12)">WC-3</div>
 <div style="position:absolute;left:12%;top:65%;width:31%;height:7%;border-bottom:1px dashed #222;padding:2px">corridor</div>
 <div style="position:absolute;left:66%;top:72%;width:30%;height:24%;border:1px solid #222;padding:4px">Training</div>
 <div style="position:absolute;left:46%;top:84%;font-size:16px">● YOU ARE HERE</div>
</div>
<p style="font-size:11px;margin-top:6px">WC = Wellbeing Conversation rooms. Rev. 03/2023.</p>`,
  },
  f11_clip: {
    style: 'log', paper: 'clip',
    html: `<h1>Kessler &amp; Daughters — Change Order ${P}-07</h1>
<p>Per client (P&amp;C / R. Haverly): close in WC-1, WC-2, WC-3 along the south corridor. New partition, 5/8" board, NO DOOR, no access panel. Tape and finish to match.</p>
<p>Client says rooms are "decommissioned, contents to remain."</p>
<p class="hand">Rooms not empty. Chairs still there. Smell. Told Whitlock, he said do the job.</p>
<p class="hand">Someone knocked from inside while Ray was taping. Ray quit.</p>`,
  },
  f11_cred: {
    style: 'sticky',
    html: `<div class="hand">INDEX ADMIN<br>wb-admin<br>Sm1leAlways!<br><br>(console on ${X} only)</div>`,
    secret: 'cred',
  },
  f11_transcript: {
    style: 'print',
    html: `<h1>Wellbeing Conversation · WC-2 · Session 418</h1>
<p>00:00 Participant seated. Index 52.</p>
<p>00:40 Prompt: "Think of something that makes you happy." Index 61.</p>
<p>03:15 Participant asks how long. No response given. Index 49.</p>
<p>21:00 Participant crying. Index 12.</p>
<p>58:30 Participant smiling. Index 88.</p>
<p>2:10:00 Index 100.0. Matches Reference.</p>
<p>2:10:01 Session complete. Participant marked for reference set.</p>
<p style="font-size:12px">Do not remove participant. Do not open door.</p>`,
    secret: 'transcript',
  },
  f11_list: {
    style: 'sticky',
    html: `<div class="hand">Ray's crowbar is on the scaffold by the stairs if you need the stair door, it's jammed again. Elevator's fine.</div>`,
  },
  // ---------------- 5: DATA CENTER ----------------
  f15_noc: {
    style: 'print',
    html: `<h1>Data Center · Rack Map</h1>
<table>
<tr><td>Row A</td><td>Storage</td></tr>
<tr><td>Row B</td><td>Compute (claims)</td></tr>
<tr><td>Row C</td><td>Index ingest · camera feeds</td></tr>
<tr><td>Row D</td><td>Index scoring · <b>D07: Access control (ACX)</b></td></tr>
<tr><td>Row E</td><td>Reference model</td></tr>
</table>
<p style="font-size:12px;margin-top:10px">ACX controls all card readers and stair re-entry. If it locks up see the note on the rack.</p>`,
  },
  f15_sticky: {
    style: 'sticky',
    html: `<div class="hand">ACX frozen? pull BOTH PSUs, count to 10, plug back in. it boots into MAINT = every stair door unlocked.<br>DON'T leave it like that. — Priya</div>`,
  },
  f15_ref: {
    style: 'print', selfLit: false,
    html: `<h1>Reference Face · v41</h1><div id="refface"></div>
<p style="font-size:12px">Composite of top 0.5% of all Index frames, eye region excluded. Used as the 100.0 target for scoring.</p>
<p style="font-size:12px">v41 built with Wellbeing session data. Badge 00000 assigned to Reference for testing.</p>`,
    secret: 'ref',
  },
  f15_badge: {
    style: 'log', paper: 'clip',
    html: `<h1>Badge Activity · 00000</h1>
<table>
<tr><td>Holder</td><td>REFERENCE (test)</td></tr>
<tr><td>Index today</td><td>100.0</td></tr>
<tr><td>Index 30-day</td><td>100.0</td></tr>
<tr><td>Last read</td><td>STAIR A + B · ALL FLOORS</td></tr>
<tr><td>Status</td><td>IN BUILDING</td></tr>
</table>
<p class="hand" style="margin-top:10px">This badge was never printed. — P.N.</p>`,
  },
  // ---------------- 6: EXECUTIVE ----------------
  f19_assist: {
    style: 'sticky',
    html: `<div class="hand">If he won't answer, the release is under my desk. Don't knock. He doesn't like knocking anymore.<br>— M.</div>`,
  },
  f19_slips: {
    style: 'log', paper: 'card',
    html: `<h1>While You Were Out</h1>
<table>
<tr><td>10/17 09:20</td><td>Tom Brandt</td><td>Re: his wife. Please call.</td></tr>
<tr><td>10/17 11:05</td><td>Tom Brandt</td><td>Same.</td></tr>
<tr><td>10/17 14:40</td><td>Tom Brandt</td><td>Says he is coming in.</td></tr>
<tr><td>10/18 08:02</td><td>D. Ames</td><td>Urgent. Will come up.</td></tr>
<tr><td>10/18 08:15</td><td>Security</td><td>Badge 00000 on ${X}.</td></tr>
<tr><td>10/18 08:16</td><td>—</td><td>Your extension. No one on the line, only breathing.</td></tr>
</table>`,
  },
  f19_ames: {
    style: 'email',
    html: `<div class="hdr"><b>From:</b> Dana Ames<br><b>To:</b> R. Haverly<br><b>Subject:</b> Re: turn it off</div>
<p>Rob,</p>
<p>I can't. Admin is on your console and nowhere else. You set it up that way.</p>
<p>It was on ${P} again last night. I watched the feed. It looked straight into the camera and the floor average went to 100.</p>
<p>Please open your door.</p>
<p>D.</p>`,
  },
  f19_letter: {
    style: 'print',
    html: `<p class="hand">I built it to measure us. Then we started building ourselves to fit the measurement, and it started building itself out of what fit.</p>
<p class="hand">I can turn the scoring off from here. I haven't, because when I sit at the console I can hear it in the hall outside, smiling.</p>
<p class="hand">It doesn't hurt the ones who score well. It only wants us to be the face. I locked the building so it stays inside with me.</p>
<p class="hand">If you are reading this I'm sorry. Take the gondola key. Go down the outside. Don't look in the windows.</p>
<p class="hand">— R.H.</p>`,
    secret: 'haverly',
  },
  // ---------------- ROOF ----------------
  r_bmu: {
    style: 'print', paper: 'card',
    html: `<h1>BMU — Building Maintenance Unit</h1>
<p>Key switch to ON. Hold DOWN to lower. Release to stop.</p>
<p>Platform rated 2 persons / 500 lb. Do not operate in high wind.</p>`,
  },
};

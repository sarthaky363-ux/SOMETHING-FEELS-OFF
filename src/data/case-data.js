// SOMETHING FEELS OFF — story + world data for the web port.
// Extracted from the original Python/Ursina game (case_data.py, level.py, config.py).
// COORDINATES: all [x, y, z] values are the ORIGINAL Ursina coordinates (Y up, +Z = "north").
// In Three.js use: three.x = x, three.y = y, three.z = -z   (so +Z north becomes -Z, Three's forward).
// Yaw degrees below are Ursina yaw (0 = facing +Z/north, 90 = facing +X/east). Three yaw = -yaw (radians of -yaw).

export const STORY =
{
  "CLUES": [
    {
      "clueId": "C01",
      "shortLabel": "Pried Case Latch",
      "title": "Pried Display Case Latch",
      "location": "Robotics Lab — Display Case",
      "room": "Robotics Lab",
      "category": "Physical",
      "summary": "Display case latch forced open with a flat steel tool.",
      "description": "The brass-steel clasp on the AURA case\nshows fresh inward pry marks.\nWhoever opened it did not shatter the\nglass — they wedged a thin flat blade\nunder the latch tongue and popped it.",
      "uvOnly": false,
      "redHerring": false,
      "boardLinks": [
        "C02",
        "C03",
        "C07",
        "C14"
      ],
      "timelineTime": "3:15"
    },
    {
      "clueId": "C02",
      "shortLabel": "Pegboard Outline",
      "title": "Pegboard With Empty Screwdriver Outline",
      "location": "Robotics Lab — West Wall",
      "room": "Robotics Lab",
      "category": "Physical",
      "summary": "Precision screwdriver missing from its chalk outline.",
      "description": "Wrench and pliers hang in place, but the\ncenter slot on the lab pegboard is empty.\nOnly its pale outline and bare pegs\nremain. The missing screwdriver matches\nthe width of the pry marks on the case.",
      "uvOnly": false,
      "redHerring": false,
      "boardLinks": [
        "C01",
        "C03"
      ],
      "timelineTime": null
    },
    {
      "clueId": "C03",
      "shortLabel": "Screwdriver in Tape",
      "title": "Precision Screwdriver in Torn Blue Tape",
      "location": "Corridor — Recycling Bin",
      "room": "Corridor",
      "category": "Physical",
      "summary": "Missing lab screwdriver wrapped in torn blue tape.",
      "description": "Wedged beside the recycling bin lid is\nthe precision flathead screwdriver from\nthe lab pegboard, its shaft hastily\nwrapped in torn strips of blue lab\nmasking tape to hide fingerprints.",
      "uvOnly": false,
      "redHerring": false,
      "boardLinks": [
        "C01",
        "C02"
      ],
      "timelineTime": null
    },
    {
      "clueId": "C04",
      "shortLabel": "Keypad Door Log",
      "title": "Door Log: 3:41 & 3:52 on Mr. Rao's Code",
      "location": "Robotics Lab — Keypad Terminal",
      "room": "Robotics Lab",
      "category": "Digital",
      "summary": "Keypad log records Mr. Rao's temp code at 3:41 & 3:52.",
      "description": "The Robotics Lab keypad log lists the\nlast two afternoon unlocks:\n  15:41  TEMP_CODE_RAO  (GRANTED)\n  15:52  TEMP_CODE_RAO  (GRANTED)\nSomeone used Rao's temp code twice.",
      "uvOnly": false,
      "redHerring": false,
      "boardLinks": [
        "C05",
        "C09",
        "C12",
        "C13"
      ],
      "timelineTime": "3:41"
    },
    {
      "clueId": "C05",
      "shortLabel": "Torn Notebook Page",
      "title": "Torn Notebook Page in Kabir's Writing",
      "location": "Corridor — Under the Bench",
      "room": "Corridor",
      "category": "Document",
      "summary": "Torn page under bench has Rao's code in Kabir's writing.",
      "description": "Crumpled under the corridor bench is a\ntorn spiral pad page in Kabir's sharp\nblock handwriting:\n  \"LAB TEMP CODE (RAO): 4917#\"\n  \"return slip before 4.\"",
      "uvOnly": false,
      "redHerring": false,
      "boardLinks": [
        "C04",
        "C14"
      ],
      "timelineTime": null
    },
    {
      "clueId": "C06",
      "shortLabel": "Library Scan Log",
      "title": "Library Scan Log: Kabir at 4:12",
      "location": "Library — Scan Terminal",
      "room": "Library",
      "category": "Digital",
      "summary": "Library log shows Kabir first scanned in at 4:12 PM.",
      "description": "The automated Library entry log shows no\nearlier scan for Kabir today.\nHis badge first registered at 16:12\n(4:12 PM), three minutes before the\nprototype was reported missing.",
      "uvOnly": false,
      "redHerring": false,
      "boardLinks": [
        "C13",
        "C05"
      ],
      "timelineTime": "4:12"
    },
    {
      "clueId": "C07",
      "shortLabel": "UV Glow Smudge",
      "title": "Violet Glow Smudge on Case Latch",
      "location": "Robotics Lab — Display Case Latch",
      "room": "Robotics Lab",
      "category": "UV Trace",
      "summary": "UV light reveals a glowing violet smear on the latch.",
      "description": "Under ultraviolet light, a vivid violet\ntrace lights up across the pried latch\nand glass rim — matching the reactive\nUV calibration ink used by the\nstudent robotics team.",
      "uvOnly": true,
      "redHerring": false,
      "boardLinks": [
        "C01",
        "C08"
      ],
      "timelineTime": null
    },
    {
      "clueId": "C08",
      "shortLabel": "Team Helix UV Marker",
      "title": "Team Helix Glow Marker",
      "location": "Corridor — Bench Top",
      "room": "Corridor",
      "category": "UV Trace",
      "summary": "UV light exposes a Team Helix marker on the bench.",
      "description": "Invisible in normal light, a UV stamp on\nthe corridor bench top reads \"TEAM HELIX\"\nbeside a smeared violet fingerprint —\nthe exact pigment found on the lab latch.",
      "uvOnly": true,
      "redHerring": false,
      "boardLinks": [
        "C07",
        "C05"
      ],
      "timelineTime": null
    },
    {
      "clueId": "C09",
      "shortLabel": "Staff Sign-In Sheet",
      "title": "Staff Sign-In Sheet: Rao at 3:38",
      "location": "Staff Room — Break Table",
      "room": "Staff Room",
      "category": "Document",
      "summary": "Sign-in sheet logs Mr. Rao arriving at 3:38 PM.",
      "description": "A clipboard roster on the Staff Room\nbreak table records:\n  15:38  R. Rao — Maintenance\nThree minutes later, his temporary code\nunlocked the Robotics Lab at 3:41 PM.",
      "uvOnly": false,
      "redHerring": false,
      "boardLinks": [
        "C04",
        "C11"
      ],
      "timelineTime": "3:38"
    },
    {
      "clueId": "C10",
      "shortLabel": "Nisha's Sketchbook",
      "title": "Nisha's Sketchbook",
      "location": "Storage Room — East Shelf",
      "room": "Storage Room",
      "category": "Red Herring",
      "summary": "Personal sketchbook left by Nisha on a storage shelf.",
      "description": "Filled with aerodynamic wing studies\nand chassis doodles dated last week.\nNo notes on the AURA core or keypad —\njust Nisha's misplaced sketchbook\ntucked between storage totes.",
      "uvOnly": false,
      "redHerring": true,
      "boardLinks": [],
      "timelineTime": null
    },
    {
      "clueId": "C11",
      "shortLabel": "Vertex Labs Sticky Note",
      "title": "Sticky Note: 'Interview Vertex Labs 3:35'",
      "location": "Robotics Lab — Desk",
      "room": "Robotics Lab",
      "category": "Red Herring",
      "summary": "Desk reminder reading 'Interview Vertex Labs 3:35'.",
      "description": "A pale sticky note stuck to the desk:\n  \"Interview Vertex Labs 3:35 —\n   Zoom link in mail.\"\nIt explains why the lead desk sat empty,\nnot who took the AURA core.",
      "uvOnly": false,
      "redHerring": true,
      "boardLinks": [
        "C09"
      ],
      "timelineTime": "3:30"
    },
    {
      "clueId": "C12",
      "shortLabel": "Master Key Log",
      "title": "Master Key Log: Ms. D'Souza at 4:10 Only",
      "location": "Staff Room — Kitchenette Counter",
      "room": "Staff Room",
      "category": "Document",
      "summary": "Key ledger shows Ms. D'Souza only at 4:10 PM.",
      "description": "The physical master key sign-out ledger\nlists a single afternoon entry:\n  16:10  E. D'Souza — Master Key (4:10)\nShe did not hold the master key during\nthe 3:41 or 3:52 lab entries.",
      "uvOnly": false,
      "redHerring": false,
      "boardLinks": [
        "C04",
        "C13"
      ],
      "timelineTime": "4:10"
    },
    {
      "clueId": "C13",
      "shortLabel": "Corridor CCTV Feed",
      "title": "Corridor CCTV: 3:41–3:52 Freeze & 4:08 Figure",
      "location": "Staff Room — Security Monitor",
      "room": "Staff Room",
      "category": "Digital",
      "summary": "Camera froze 3:41–3:52; vague figure with bag at 4:08.",
      "description": "Corridor CAM-02 archive shows:\n  15:41–15:52  Signal frozen (clock still ticks)\n  16:08        Blurry figure carrying a bag,\n               build only vaguely like Kabir.\nSupports the lab window gap — not standalone proof.",
      "uvOnly": false,
      "redHerring": false,
      "boardLinks": [
        "C04",
        "C06",
        "C09",
        "C12"
      ],
      "timelineTime": "3:52"
    },
    {
      "clueId": "C14",
      "shortLabel": "Locker 14 AURA Core",
      "title": "AURA Prototype Recovered From Locker 14",
      "location": "Corridor — Locker 14 (Code 4917)",
      "room": "Corridor",
      "category": "Physical",
      "summary": "AURA core found hidden inside Locker 14 under code 4917.",
      "description": "Inside Locker 14, unlocked with Rao's\ncompromised 4917 code from C05, sits\nTeam Orion's missing AURA drone core\nwrapped in a jacket beside blue lab tape.",
      "uvOnly": false,
      "redHerring": false,
      "boardLinks": [
        "C01",
        "C05",
        "C08",
        "C13"
      ],
      "timelineTime": "4:15"
    }
  ],
  "SUSPECTS": [
    {
      "suspectId": "rao",
      "name": "Mr. Rao",
      "role": "Faculty Mentor / Teacher",
      "greeting": "Detective. Look, I have a call waiting, so make this brief.\nI left the Robotics Lab well before anything went missing.",
      "position": [
        -7.8,
        0.0,
        1.15
      ],
      "yaw": 158.0,
      "skinHex": "#B98D6C",
      "hairHex": "#343740",
      "torsoHex": "#6C7D90",
      "accentHex": "#32496B",
      "pantsHex": "#252B37",
      "hasGlasses": true,
      "idlePhase": 0.2,
      "heightScale": 1.02
    },
    {
      "suspectId": "nisha",
      "name": "Nisha Verma",
      "role": "Team Orion Captain",
      "greeting": "Please tell me you found the AURA core. Team Orion spent\nfour months building that housing — nobody else touches it.",
      "position": [
        -4.3,
        0.0,
        1.15
      ],
      "yaw": 184.0,
      "skinHex": "#BA8B6B",
      "hairHex": "#1E2129",
      "torsoHex": "#2D5968",
      "accentHex": "#6FA1B2",
      "pantsHex": "#232B3A",
      "hasGlasses": false,
      "idlePhase": 1.7,
      "heightScale": 0.95
    },
    {
      "suspectId": "dsouza",
      "name": "Ms. D'Souza",
      "role": "Lab Assistant",
      "greeting": "I am still shaken up, Detective. When I unlocked the lab\nfor evening cleanup, the display case was already empty.",
      "position": [
        3.7,
        0.0,
        -1.1
      ],
      "yaw": -18.0,
      "skinHex": "#C89B7B",
      "hairHex": "#3B2F2B",
      "torsoHex": "#B9C3D0",
      "accentHex": "#445C78",
      "pantsHex": "#2A3242",
      "hasGlasses": true,
      "idlePhase": 3.1,
      "heightScale": 0.96
    },
    {
      "suspectId": "kabir",
      "name": "Kabir Mehta",
      "role": "Rival Team Helix",
      "greeting": "Why am I stuck in the corridor? I had nothing to do with\nTeam Orion's drone disappearing. Check somebody else.",
      "position": [
        6.1,
        0.0,
        0.85
      ],
      "yaw": 212.0,
      "skinHex": "#B78768",
      "hairHex": "#1B1E25",
      "torsoHex": "#262E3F",
      "accentHex": "#584B78",
      "pantsHex": "#1D222E",
      "hasGlasses": false,
      "idlePhase": 4.4,
      "heightScale": 1.0
    }
  ],
  "STATEMENTS": [
    {
      "statementId": "S01",
      "suspectId": "rao",
      "topicKey": "afternoon",
      "topicLabel": "The afternoon",
      "text": "I left the Robotics Lab by 3:30 PM and signed out in the staff wing.",
      "clearedBy": "C09",
      "contradictionId": null,
      "tenseText": "Like I told you, I stepped out by 3:30 PM and signed in at the staff break room.",
      "defensiveText": "Look at the clock on the wall if you want, I left the lab before 3:30 PM — check the staff roster."
    },
    {
      "statementId": "S02",
      "suspectId": "rao",
      "topicKey": "lab_door",
      "topicLabel": "The lab door",
      "text": "My temporary keypad code stayed on my desk slip — I never unlocked the lab after 3:30.",
      "clearedBy": null,
      "contradictionId": null,
      "tenseText": "Wait — I wrote the temp code on a slip for cleanup, sure, but I never punched it in after 3:30.",
      "defensiveText": "If someone read that temp code slip off my desk, that is on lab security, not me."
    },
    {
      "statementId": "S03",
      "suspectId": "rao",
      "topicKey": "rival_team",
      "topicLabel": "The rival team",
      "text": "Team Helix knew the corridor schedule, though I never gave them my keypad code.",
      "clearedBy": null,
      "contradictionId": null,
      "tenseText": "Kabir was hanging around the hall earlier asking about lab hours, though I never shared my code.",
      "defensiveText": "Why keep pressing me on Team Helix? Ask Kabir why he stayed around the lockers past four."
    },
    {
      "statementId": "S04",
      "suspectId": "nisha",
      "topicKey": "afternoon",
      "topicLabel": "The afternoon",
      "text": "I finished bench calibration around 3:45 PM while the AURA core was still inside the case.",
      "clearedBy": null,
      "contradictionId": null,
      "tenseText": "I wrapped calibration before 3:45 PM — the core was definitely still locked inside when I packed up.",
      "defensiveText": "I was not hovering over the case! I shut down my bench, walked straight out, and came back for finals."
    },
    {
      "statementId": "S05",
      "suspectId": "nisha",
      "topicKey": "lab_door",
      "topicLabel": "The lab door",
      "text": "I never went into the storage room off the lab at all today.",
      "clearedBy": null,
      "contradictionId": null,
      "tenseText": "Maybe I poked my head into storage earlier in the week, not this afternoon — I went straight out.",
      "defensiveText": "So what if my sketchbook ended up on a shelf? I didn't touch storage during the theft."
    },
    {
      "statementId": "S06",
      "suspectId": "nisha",
      "topicKey": "rival_team",
      "topicLabel": "The rival team",
      "text": "Kabir kept lingering near the Robotics Lab door asking about Orion's core specs.",
      "clearedBy": null,
      "contradictionId": null,
      "tenseText": "Kabir stayed right outside the glass staring at our case — I thought he was just trying to rattle us.",
      "defensiveText": "We spent months tuning AURA while Helix kept slipping behind. Who else gains from tonight's delay?"
    },
    {
      "statementId": "S07",
      "suspectId": "dsouza",
      "topicKey": "afternoon",
      "topicLabel": "The afternoon",
      "text": "I entered the Robotics Lab to clean at 4:10 PM and found the display case empty.",
      "clearedBy": "C12",
      "contradictionId": null,
      "tenseText": "I started my rounds at 4:10 PM sharp, Detective. The glass was already unlatched when I stepped inside.",
      "defensiveText": "Please check my logbook before doubting me — at 4:10 PM the prototype was already gone."
    },
    {
      "statementId": "S08",
      "suspectId": "dsouza",
      "topicKey": "lab_door",
      "topicLabel": "The lab door",
      "text": "I only checked out the master key at 4:10 PM — not once before then.",
      "clearedBy": "C12",
      "contradictionId": null,
      "tenseText": "Nobody else touched the master key ring all afternoon. It sat on the staff counter until 4:10 PM.",
      "defensiveText": "Why keep asking about the key? I signed it out once at 4:10 PM and locked back up right after."
    },
    {
      "statementId": "S09",
      "suspectId": "dsouza",
      "topicKey": "rival_team",
      "topicLabel": "The rival team",
      "text": "Around 4:11 PM I saw Kabir hurrying down the corridor toward the Library.",
      "clearedBy": null,
      "contradictionId": null,
      "tenseText": "He brushed past the recycling bin at 4:11 PM carrying his jacket bag, heading straight for the Library.",
      "defensiveText": "I am certain it was Kabir near the lockers at 4:11 PM — he looked startled when the staff door slid open."
    },
    {
      "statementId": "S10",
      "suspectId": "kabir",
      "topicKey": "afternoon",
      "topicLabel": "The afternoon",
      "text": "I was inside the Library studying straight from 3:30 PM until the alarm.",
      "clearedBy": null,
      "contradictionId": "X01",
      "tenseText": "Look, I sat in the Library from 3:30 PM on. Maybe the terminal missed my earlier badge tap.",
      "defensiveText": "Why do you keep circling back to my alibi? I said I was studying in the Library since 3:30 PM."
    },
    {
      "statementId": "S11",
      "suspectId": "kabir",
      "topicKey": "lab_door",
      "topicLabel": "The lab door",
      "text": "I do not know Mr. Rao's temporary keypad code and never unlocked the lab.",
      "clearedBy": null,
      "contradictionId": "X02",
      "tenseText": "Teachers change door codes every week — I wouldn't even know what Rao's keypad number looked like.",
      "defensiveText": "Just drop the keypad questions. I never went inside Orion's lab after 3:30."
    },
    {
      "statementId": "S12",
      "suspectId": "kabir",
      "topicKey": "rival_team",
      "topicLabel": "The rival team",
      "text": "I never touch Team Orion's equipment or go near their display case.",
      "clearedBy": null,
      "contradictionId": "X03",
      "tenseText": "Helix and Orion compete on the track, that is it. Nobody from my bench went near their display case.",
      "defensiveText": "Being rivals does not make me a thief. Keep blaming Helix if you want, you still lack proof."
    }
  ],
  "CONTRADICTIONS": [
    {
      "contradictionId": "X01",
      "suspectId": "kabir",
      "statementId": "S10",
      "title": "Kabir Lied About Being in the Library From 3:30",
      "requiredClues": [
        "C06"
      ],
      "partialHints": {},
      "confessionLine": "Wait — the badge terminal logged 4:12?! Alright, fine!\nI wasn't in the library at 3:30 — I stayed out in the wing!",
      "summary": "C06 proves Kabir first scanned into the Library at 4:12 PM, breaking his 3:30 alibi."
    },
    {
      "contradictionId": "X02",
      "suspectId": "kabir",
      "statementId": "S11",
      "title": "Kabir Had Mr. Rao's Code & Entered the Lab",
      "requiredClues": [
        "C05",
        "C04"
      ],
      "partialHints": {
        "C05": "So you found a torn scrap with numbers — that does not prove\nanyone punched Rao's code into the lab door.",
        "C04": "Rao's temp code unlocked the door at 3:41 and 3:52. Prove I\neven knew his code — you have nothing tying it to me."
      },
      "confessionLine": "No — where did you pull that torn page from?! Okay!\nI copied Rao's 4917# code and unlocked the lab at 3:41 and 3:52!",
      "summary": "C05 (Kabir's handwritten code note) + C04 (3:41 & 3:52 keypad log) prove Kabir entered the lab."
    },
    {
      "contradictionId": "X03",
      "suspectId": "kabir",
      "statementId": "S12",
      "title": "Kabir Touched Orion's Display Case Latch",
      "requiredClues": [
        "C07",
        "C08"
      ],
      "partialHints": {
        "C07": "A violet smudge on the case latch? Anyone in robotics could\nhave calibration glow on their hands. Tie it to Team Helix.",
        "C08": "Fine, Team Helix uses UV ink markers on the corridor bench.\nThat still doesn't put my pigment on Orion's display case."
      },
      "confessionLine": "The UV ink didn't wipe off?! Listen — I pried the latch with\nthe lab screwdriver and hid the AURA core to stall Team Orion!",
      "summary": "C07 (UV smudge on case latch) + C08 (Team Helix UV marker) prove Kabir pried the case."
    }
  ],
  "ANOMALIES": [
    {
      "anomalyId": "A01",
      "label": "Locker 13 Door Ajar",
      "room": "Corridor",
      "isRealClue": true,
      "gutHeadline": "Something feels off.",
      "gutNote": "Locker 13 stands slightly open — fresh scuff marks trail right toward Locker 14.",
      "relatedClues": [
        "C05",
        "C14"
      ]
    },
    {
      "anomalyId": "A02",
      "label": "Wall Clock Running 11 Minutes Slow",
      "room": "Robotics Lab",
      "isRealClue": true,
      "gutHeadline": "Something feels off.",
      "gutNote": "This wall clock runs 11 minutes slow. Rely on digital logs rather than room clocks.",
      "relatedClues": [
        "C04",
        "C06",
        "C13"
      ]
    },
    {
      "anomalyId": "A03",
      "label": "Backwards Library Chair",
      "room": "Library",
      "isRealClue": false,
      "gutHeadline": "Something feels off.",
      "gutNote": "Chair pushed in backwards, likely left by a hurried reader earlier. Probably unrelated.",
      "relatedClues": []
    },
    {
      "anomalyId": "A04",
      "label": "Warm Lamp on Unplugged Desk",
      "room": "Staff Room",
      "isRealClue": false,
      "gutHeadline": "Something feels off.",
      "gutNote": "Lamp feels warm despite its dangling plug — old backup bulb cell, harmless red herring.",
      "relatedClues": []
    }
  ],
  "TIMELINE_EVENTS": [
    {
      "eventId": "T01",
      "timeLabel": "3:15",
      "cardSummary": "AURA core locked in case after pre-demo test",
      "supportingClues": [
        "C01"
      ],
      "supportingStatements": [
        "S04"
      ],
      "unverifiedSummary": "Pre-demo lab testing concludes cleanly"
    },
    {
      "eventId": "T02",
      "timeLabel": "3:30",
      "cardSummary": "Rao leaves Lab with code slip left on desk",
      "supportingClues": [
        "C11"
      ],
      "supportingStatements": [
        "S01",
        "S02"
      ],
      "unverifiedSummary": "Faculty mentor departs Robotics Lab"
    },
    {
      "eventId": "T03",
      "timeLabel": "3:38",
      "cardSummary": "Rao signs Staff Room maintenance roster",
      "supportingClues": [
        "C09"
      ],
      "supportingStatements": [
        "S01"
      ],
      "unverifiedSummary": "Staff Break Table roster signed"
    },
    {
      "eventId": "T04",
      "timeLabel": "3:41",
      "cardSummary": "First temp-code lab unlock; CCTV stream freezes",
      "supportingClues": [
        "C04",
        "C13"
      ],
      "supportingStatements": [
        "S11"
      ],
      "unverifiedSummary": "First keypad entry / camera feed interruption"
    },
    {
      "eventId": "T05",
      "timeLabel": "3:52",
      "cardSummary": "Second temp-code unlock as CCTV freeze ends",
      "supportingClues": [
        "C04",
        "C13"
      ],
      "supportingStatements": [
        "S11"
      ],
      "unverifiedSummary": "Second lab entry / corridor stream resumes"
    },
    {
      "eventId": "T06",
      "timeLabel": "4:10",
      "cardSummary": "D'Souza checks Master Key; bag figure on cam",
      "supportingClues": [
        "C12",
        "C13"
      ],
      "supportingStatements": [
        "S07",
        "S08",
        "S09"
      ],
      "unverifiedSummary": "Master key checkout / hallway movement seen"
    },
    {
      "eventId": "T07",
      "timeLabel": "4:12",
      "cardSummary": "Kabir first scans badge at Library terminal",
      "supportingClues": [
        "C06"
      ],
      "supportingStatements": [
        "S10"
      ],
      "unverifiedSummary": "Library terminal entry logged afternoon"
    },
    {
      "eventId": "T08",
      "timeLabel": "4:15",
      "cardSummary": "Empty AURA case reported & wing held",
      "supportingClues": [
        "C01",
        "C07"
      ],
      "supportingStatements": [
        "S07"
      ],
      "unverifiedSummary": "Prototype missing; inquiry opens"
    }
  ],
  "EPILOGUES": [
    {
      "suspectId": "rao",
      "heading": "MR. RAO // FACULTY MENTOR",
      "body": "Cleared by the 3:38 staff roster, Mr. Rao received a formal warning for leaving\ntemporary access codes unsecured on his desk. He declined the external interview\nand instituted digital rotating pins before Friday evening demonstrations."
    },
    {
      "suspectId": "nisha",
      "heading": "NISHA VERMA // TEAM ORION CAPTAIN",
      "body": "With the unharmed AURA core recovered from Locker 14 with minutes to spare,\nNisha and Team Orion reassembled the flight mount and made the 5:00 showcase\ninspection with steady telemetry across every channel."
    },
    {
      "suspectId": "dsouza",
      "heading": "MS. D'SOUZA // LAB ASSISTANT",
      "body": "Exonerated cleanly by her 4:10 master key ledger and corridor sighting, Ms. D'Souza\nwas the first to log the faulty CAM-02 repeater loop and swapped the drifted\nlab wall clock before evening lockup."
    },
    {
      "suspectId": "kabir",
      "heading": "KABIR MEHTA // TEAM HELIX",
      "body": "Facing academic probation after his alibi and lab entries collapsed, Kabir\nhanded over Team Helix's calibration log without further excuses. \"I only meant\nto delay Orion past check-in,\" he told the dean. \"Not wreck the board.\""
    }
  ],
  "REACTIVE_GREETINGS": {
    "rao": {
      "calm": "Detective. Look, I have a call waiting, so make this brief.\nI left the Robotics Lab well before anything went missing.",
      "tense": "Still here, Detective? I already told you my timeline —\nthe afternoon is slipping away and finals start shortly.",
      "defensive": "Listen to me cleanly: I had an off-campus call after 3:30,\nnothing to do with that lab case. Look closely at the keypad log."
    },
    "nisha": {
      "calm": "Please tell me you found the AURA core. Team Orion spent\nfour months building that housing — nobody else touches it.",
      "tense": "Lockup is getting closer, Detective. If Team Orion misses demo\ninspection at six, four months of flight work go down the drain.",
      "defensive": "Why do you keep coming back to me? Every minute you stall in the\ncorridor makes it easier for whoever hid our core to walk away."
    },
    "dsouza": {
      "calm": "I am still shaken up, Detective. When I unlocked the lab\nfor evening cleanup, the display case was already empty.",
      "tense": "I keep replaying opening that door, Detective... Everything in the\nwing feels slightly hurried today. Did you check the staff counter?",
      "defensive": "I am just trying to keep the wing tidy before lockup.\nMy master key entry at 4:10 speaks for itself — ask someone else."
    },
    "kabir": {
      "calm": "Why am I stuck in the corridor? I had nothing to do with\nTeam Orion's drone disappearing. Check somebody else.",
      "tense": "Again? I already answered your questions. Look, finals are in\nless than an hour — can we wrap this up?",
      "defensive": "Stop circling me like you caught something. You have blurry hallway\nguesses, not evidence. Leave me out of it.",
      "postCrack": "Look... you already broke every excuse I gave you.\nGo ahead and verify the timeline if you need to. I am not running."
    }
  },
  "KABIR_POST_CRACK_TOPICS": {
    "afternoon": "I lied about sitting in the Library at 3:30. I waited by the bench until\nRao walked out, then tried to look busy in the Library before 4:15.",
    "labDoor": "I copied 4917# off the scrap on Rao's desk earlier. Unlocked the lab\nat 3:41 and went back at 3:52 to wipe the counter and hide the driver.",
    "rivalTeam": "I didn't want Orion to sweep the showcase. I stashed AURA in Locker 14\nwith the same code — I was going to put it back after inspection."
  },
  "AMBIENT_STARE_LINES": {
    "rao": [
      "Is there something else, Detective, or are we finished here?",
      "Staring at me will not rewind the afternoon clock."
    ],
    "nisha": [
      "Why are you looking at me like that? Go check the lab door.",
      "Please don't waste time — Team Orion needs that core back before six."
    ],
    "dsouza": [
      "Oh — excuse me, Detective. Just wiping some dust off my sleeve.",
      "Did you need something else? The staff counter log is right inside."
    ],
    "kabir": [
      "Quit staring at me. Go look somewhere else.",
      "What? I'm just checking my phone. Ask somebody else."
    ],
    "kabirCracked": [
      "...Look, I told you everything. What else do you want me to say?",
      "The locker code is from the page. I didn't wreck the core."
    ]
  }
}
;

export const WORLD = {
  units: 'meters',
  ceilingHeight: 3.4, wallThickness: 0.24, doorWidth: 1.8, doorHeight: 2.5,
  player: {
    spawn: [-9.5, 0, 0], spawnYaw: 90, eyeHeight: 1.55, radius: 0.34,
    walkSpeed: 4.2, runSpeed: 7.0, fov: 78, interactDistance: 3.1,
    uvClueRange: 3.0, uvTorchRange: 7.5, uvConeCos: 0.78,
  },
  // Axis-aligned rooms: [xMin, xMax, zMin, zMax]
  rooms: {
    'Corridor':      { bounds: [-12, 12, -2, 2],   floor: 'terrazzo tile, glossy, scuffed', mood: 'narrow, dim, cold fluorescent, one tube flickers irregularly' },
    'Robotics Lab':  { bounds: [-12, 0, 2, 12],    floor: 'terrazzo tile', mood: 'tall bright reveal: spotlit empty display case, dusk window on north wall' },
    'Storage Room':  { bounds: [0, 6, 4, 10],      floor: 'concrete', mood: 'one bare warm bulb, open shelves with crates' },
    'Library':       { bounds: [-12, -1, -11, -2], floor: 'worn wood planks', mood: 'warm green banker lamp, bookshelves on 3 walls + a freestanding shelf' },
    'Staff Room':    { bounds: [1, 12, -10, -2],   floor: 'jittered staff tile', mood: 'warm pendant over break table, kitchenette counter, CCTV desk' },
  },
  // Doors slide sideways. axis 'x' = wall runs along X at fixed z; axis 'z' = wall runs along Z at fixed x.
  doors: [
    { id: 'door_robotics_lab', label: 'Robotics Lab Door', axis: 'x', fixed: 2.12,  center: -6.0, slideDir: -1, note: 'leaf has a glass vision window so the player can see the lit case from the corridor' },
    { id: 'door_library',      label: 'Library Door',      axis: 'x', fixed: -2.12, center: -6.5, slideDir: -1 },
    { id: 'door_staff_room',   label: 'Staff Room Door',   axis: 'x', fixed: -2.12, center: 6.5,  slideDir: 1 },
    { id: 'door_storage_room', label: 'Storage Room Door', axis: 'z', fixed: 0.12,  center: 7.0,  slideDir: 1 },
  ],
  // Interactable clue hitboxes: center + size (full extents). uvOnly clues are invisible until torch ON, aimed, and within 3 m.
  clueHitboxes: {
    C01: { center: [-6.08, 0.94, 6.37], size: [0.34, 0.24, 0.20], what: 'pried brass latch on south face of display case' },
    C02: { center: [-11.88, 1.72, 7.0], size: [0.24, 1.16, 1.66], what: 'pegboard on lab west wall with pale empty screwdriver outline' },
    C03: { center: [-0.55, 0.94, -1.56], size: [0.44, 0.28, 0.40], what: 'screwdriver in torn blue tape on top of corridor recycling bin (south wall)' },
    C04: { center: [-0.12, 1.45, 5.45], size: [0.24, 0.60, 0.46], what: 'keypad terminal on lab east wall; screen lists 15:41 and 15:52 TEMP_CODE_RAO' },
    C05: { center: [-2.70, 0.12, -1.42], size: [0.48, 0.28, 0.44], what: 'crumpled torn page on floor under corridor bench: LAB TEMP CODE (RAO): 4917#' },
    C06: { center: [-3.0, 1.12, -4.35], size: [0.64, 0.50, 0.36], what: 'library scan terminal near the entrance; log shows KABIR M. 16:12' },
    C07: { center: [-5.80, 1.14, 6.34], size: [0.36, 0.32, 0.22], what: 'violet UV smudge on case latch/glass rim', uvOnly: true },
    C08: { center: [-2.35, 0.56, -1.60], size: [0.56, 0.24, 0.36], what: 'UV "TEAM HELIX" stamp + fingerprint on corridor bench top', uvOnly: true },
    C09: { center: [4.88, 0.88, -5.90], size: [0.42, 0.24, 0.46], what: 'clipboard sign-in sheet on staff break table: 15:38 R. Rao' },
    C10: { center: [5.16, 1.16, 5.28], size: [0.44, 0.34, 0.44], what: "Nisha's sketchbook on storage east shelf (red herring)" },
    C11: { center: [-1.76, 0.88, 10.72], size: [0.36, 0.24, 0.36], what: 'sticky note on lab desk (red herring)' },
    C12: { center: [8.05, 1.02, -9.35], size: [0.52, 0.24, 0.44], what: 'master key ledger on staff kitchenette counter' },
  },
  // Stations (non-clue interactables)
  stations: {
    cctv_monitor: { label: 'Corridor CCTV Monitor', center: [4.65, 1.04, -9.35], size: [0.88, 0.56, 0.48], opens: 'cctv' },
    locker_14:    { label: 'Locker 14 Keypad',      center: [7.89, 1.18, 1.47],  size: [0.56, 1.85, 0.34], opens: 'keypad (code 4917), unlocks clue C14' },
  },
  // Ambient wrongness probed with hold-Q (gut check)
  anomalyHitboxes: {
    A01: { center: [7.31, 1.02, 1.52], size: [0.64, 2.04, 0.50], what: 'Locker 13 hinged door ajar ~13 degrees, blue tape glint inside' },
    A02: { center: [-6.0, 2.48, 11.90], size: [0.76, 0.76, 0.34], what: 'lab wall clock on north wall that runs 11 minutes slow' },
    A03: { center: [-4.16, 0.48, -7.72], size: [0.62, 0.84, 0.62], what: 'library chair pushed in backwards' },
    A04: { center: [1.85, 0.65, -9.30], size: [1.15, 1.25, 0.90], what: 'staff-room desk lamp that is warm but unplugged' },
  },
  // 20 lockers along the corridor NORTH wall (z face ~1.5). Locker n center x: 0.65 + (n-1)*0.52 + (n>10 ? 0.42 : 0).
  lockers: { count: 20, firstX: 0.65, pitch: 0.52, secondBankExtra: 0.42, bodyDepth: 0.48, height: 2.04, special: { 13: 'door ajar 13deg + tape glint (A01)', 14: 'keypad bezel on door; inside: folded dark jacket + AURA core on small base with 4 pods (cold cyan core; glows AMBER #FFB000 on reveal)' } },
  // Corridor props (south wall z ~ -1.5 unless noted)
  corridorProps: [
    'worn bench (x -3.2 .. -1.9, against south wall)', 'recycling bin with lid at x -0.55', 'vending machine at x 1.9 (cool cyan glow, always SOLD OUT)',
    'cork board with notices, robotics-comp poster, library poster, cleaning notice', 'ceiling beam ribs + conduit pipe', 'paper scrap on floor near bin',
  ],
  labProps: [
    'display case on pedestal at (-6, 7): glass box, EMPTY U-cradle inside, hero spotlight above', 'pegboard on west wall', 'three workbenches with parts tray, motor, ESC board, scope, monitor, ribbon cable',
    'half-built backup drone (hub, loose arm, rotor, status LED)', 'researcher desk near (-1.5, 10.8) with lamp, monitor, keyboard, mug, papers, sticky note', 'whiteboard "AURA PROJECT TIMELINE" on east wall',
    'dusk window bay on north wall x -11.3..-7.7 (pink/lavender/indigo sky, campus silhouette, light shafts + floor pools)', 'wall clock (A02) on north wall', 'safety poster', 'hanging cables',
  ],
  storageProps: ['open 3-tier racks with crates', 'tote boxes', 'coiled wire', 'blue tape roll', 'bare ceiling bulb'],
  libraryProps: ['bookshelves west/south/east walls + freestanding mid shelf', 'reading table with papers', 'banker lamp', 'knit burgundy-striped sweater draped on NW chair', 'coffee mug', 'rules poster by entrance', 'scan terminal (C06) near entrance', 'wrong-way chair (A03)'],
  staffProps: ['break table with 4 chairs (x 5, z -6.2) + pendant lamp', 'kitchenette counter along south-east (x 9.3, z -9.45) with coffee maker', 'fridge', 'notice board', 'CCTV desk + monitor (x 4.65, z -9.35)', 'unplugged desk + lamp (A04)'],
};

// Light rig. radius = falloff distance, power ~ intensity multiplier, spot = downward cone. Keep ALL of these as the *look*,
// but implement with <= 8 real Three.js lights + additive glow sprites + radial "light pool" decals for the rest.
export const LIGHTS = [
  { id: 'corr_tube_main',  pos: [0, 3.15, 0],      rgb: [0.70, 0.84, 1.0], power: 0.92, flicker: true, note: 'irregular sputter, never a loop' },
  { id: 'corr_tube_west',  pos: [-8, 3.15, 0],     rgb: [0.70, 0.84, 1.0], power: 0.38 },
  { id: 'corr_tube_east',  pos: [8.5, 3.15, 0],    rgb: [0.70, 0.84, 1.0], power: 0.38 },
  { id: 'case_spot',       pos: [-6, 3.22, 7],     rgb: [1.0, 0.87, 0.70], power: 2.25, spot: true, note: 'hero light on the empty display case' },
  { id: 'lab_door_spill',  pos: [-6, 2.95, 3.8],   rgb: [1.0, 0.87, 0.70], power: 1.08, spot: true, note: 'aimed from the doorway toward the case: the sightline' },
  { id: 'lab_dusk_rim',    pos: [-9.5, 2.35, 11.4],rgb: [0.86, 0.63, 0.58], power: 1.08, spot: true },
  { id: 'lab_desk_lamp',   pos: [-1.45, 1.45, 10.95], rgb: [1.0, 0.87, 0.70], power: 1.35, spot: true },
  { id: 'storage_bulb',    pos: [3, 3.18, 7],      rgb: [1.0, 0.87, 0.70], power: 1.2, spot: true },
  { id: 'library_lamp',    pos: [-4.9, 1.48, -6.5],rgb: [1.0, 0.87, 0.70], power: 1.5, spot: true },
  { id: 'staff_pendant',   pos: [5, 2.54, -6.2],   rgb: [1.0, 0.87, 0.70], power: 2.15, spot: true },
  { id: 'lab_west_bench',  pos: [-10.2, 2.95, 7.2],rgb: [1.0, 0.87, 0.70], power: 1.05, spot: true },
  { id: 'library_shelf',   pos: [-8.8, 2.75, -6.2],rgb: [1.0, 0.87, 0.70], power: 0.88 },
  { id: 'staff_counter',   pos: [9.2, 2.85, -8.8], rgb: [1.0, 0.87, 0.70], power: 1.12, spot: true },
  { id: 'vending_glow',    pos: [1.9, 1.35, -0.75],rgb: [0.62, 0.80, 1.0], power: 0.40 },
];

export const PALETTE = {
  bg: '#0B0F1A', amber: '#FFB000', panel: '#111827', panelAlt: '#172033', border: '#2A3954', button: '#182236', buttonHover: '#24334F',
  textPrimary: '#E6ECF5', textSecondary: '#9BAAC4', textDim: '#637391', clueOutline: '#74B9D8', uvGlow: '#9D5CFF', uvBadge: '#6E46B8', danger: '#E08A8A',
  wall: '#7C889C', floor: '#6E7A8D', ceiling: '#2A3344', trim: '#364256', doorFrame: '#2B3548', doorLeaf: '#8C98AB', wood: '#785A42', woodDark: '#5E4432',
  metalDark: '#2F394A', metalLight: '#9FB0C9', counterTop: '#8B96A6', blueTape: '#4982C4',
  ambient: [0.068, 0.088, 0.142], fog: '#0B0F1A', fogStart: 6, fogEnd: 25, fogMaxOpacity: 0.74,
  rule: 'AMBER #FFB000 is ONLY for contradictions found, the gut check, and the final AURA core glow. Never use it for anything else.',
};

export const TEXT_SIZES = { title: 'large', body: 'medium', small: 'small', rule: 'ONLY three text sizes in the entire UI' };

export const GAME_CONSTANTS = {
  deadline: { startMinute: 260, endMinute: 360, startLabel: '4:20 PM', endLabel: '6:00 PM', realSecondsPerGameMinute: 8, slowFactorWhileReading: 0.45, pa: [
    { atMinute: 300, label: '5:00 PM', dimStep: 1, text: 'Attention wing occupants: School lockup begins in one hour at 6:00 PM.' },
    { atMinute: 330, label: '5:30 PM', dimStep: 2, text: 'Final reminder: Thirty minutes remaining until wing security lockdown.' } ] },
  nervousness: { onRevisit: 0.14, onAsk: 0.05, onRelevantClue: 0.24, onOtherClue: 0.08, deadlineBoostPerStep: 0.22, tenseAt: 0.30, defensiveAt: 0.65,
    relevantClues: { rao: ['C04','C05','C09','C11','C13'], nisha: ['C01','C02','C07','C10','C13'], dsouza: ['C03','C12','C13'], kabir: ['C03','C04','C05','C06','C07','C08','C13','C14'] },
    kabirFloorAfterCrack: { 1: 0.55, 2: 0.78, 3: 1.0 } },
  stareSeconds: 3, stareCooldown: 9, gutCheckHoldSeconds: 0.35,
  lockerCode: '4917', keypadHintAfterAttempts: 3,
  cctv: { rangeMinutes: [210, 255], freezeGap: [221, 233], rao: [210.5, 218.5], bagFigure: [247.5, 249.5], dsouzaFigure: [249.8, 251.5], logsC13WhenBothSeen: true },
  timelineStartOrder: ['T04','T01','T06','T03','T08','T02','T07','T05'],
  timelineCorrectOrder: ['T01','T02','T03','T04','T05','T06','T07','T08'],
  ranks: 'score = clues*5 + contradictions*15 - (timelineAttempts+keypadAttempts)*5 + (10 if not timeUp). S>=110 and 0 penalties; A>=88; B>=65; else C. Labels: "RANK S // IRONCLAD CASE", "RANK A // SHARP INVESTIGATOR", "RANK B // CASE SOLVED", "RANK C // CLOSE CALL".',
};

// ---- Game logic ported 1:1 from Python -------------------------------------------------------

export const CLUE_BY_ID = Object.fromEntries(STORY.CLUES.map(c => [c.clueId, c]));
export const SUSPECT_BY_ID = Object.fromEntries(STORY.SUSPECTS.map(s => [s.suspectId, s]));
export const STATEMENT_BY_ID = Object.fromEntries(STORY.STATEMENTS.map(s => [s.statementId, s]));
export const STATEMENTS_BY_SUSPECT = {};
for (const s of STORY.STATEMENTS) (STATEMENTS_BY_SUSPECT[s.suspectId] ||= {})[s.topicKey] = s;

export function getReactiveStatementText(stmt, nervousness, discoveredClues, kabirCracked = false) {
  if (stmt.suspectId === 'kabir' && kabirCracked) {
    const k = { afternoon: 'afternoon', lab_door: 'labDoor', rival_team: 'rivalTeam' }[stmt.topicKey];
    return STORY.KABIR_POST_CRACK_TOPICS[k] ?? stmt.text;
  }
  if (nervousness >= 0.65 && stmt.defensiveText) return stmt.defensiveText;
  if (nervousness >= 0.30 && stmt.tenseText) return stmt.tenseText;
  if (stmt.statementId === 'S02' && discoveredClues.has('C04')) return 'Wait — the keypad log shows my temp code at 3:41 and 3:52? It stayed on my desk slip, I swear.';
  if (stmt.statementId === 'S10' && discoveredClues.has('C13')) return 'Even if corridor camera glitches happened around four, I was in the Library from 3:30 onward.';
  return stmt.text;
}

// Returns [replyText, clearedStatementId|null] for evidence that does NOT crack a heard lie.
export function getCalmDeflection(suspectId, clueId, heard /* Set */, nervousness = 0, kabirCracked = false) {
  if (suspectId === 'kabir' && kabirCracked) {
    if (clueId === 'C05' || clueId === 'C14') return ["You already know 4917 works on Locker 14. The core is sitting\ninside behind my jacket — I never damaged it.", null];
    return ["I am done arguing, Detective. You broke my story open already.\nCheck Locker 14 if you need the core.", null];
  }
  if (suspectId === 'rao') {
    if (clueId === 'C09' && heard.has('S01')) return ["There you go — 3:38 PM in my own ink on the staff sign-in sheet.\nJust like I said, I was out of the lab well before 4:15.", 'S01'];
    if (clueId === 'C11') return ["Look... I had a 3:35 remote interview with Vertex Labs in my car.\nI kept quiet so the faculty board wouldn't find out, nothing more.", null];
    if (clueId === 'C13') return ["The corridor feed froze at 3:41 right after I was already in the staff\nwing. Ask whoever knew my desk code why that hallway went dark.", null];
    if (nervousness >= 0.45) return ["Please, Detective, stop waving items at me. Check the 3:38 staff\nsign-in sheet — my time in the lab ended before anything happened.", null];
    return ["I fail to see how that implicates me, Detective. Check the sign-in\nlog in the staff room if you want my whereabouts verified.", null];
  }
  if (suspectId === 'nisha') {
    if (clueId === 'C10') return ["Okay, yes — that's my sketchbook from the storage shelf. I hid my\nwing drafts there so Team Helix wouldn't peek. Harmless, I swear.", null];
    if (clueId === 'C13') return ["Look at that 4:08 silhouette — heavy jacket, carrying a bag toward\nthe Library right before Kabir scanned in. Ask him what was inside.", null];
    if (nervousness >= 0.45) return ["Stop trying to rattle me — Orion built that core! Why would we\nruin our own showcase with less than an hour left?", null];
    return ["That doesn't explain who took Orion's core. We wanted that drone\nworking for tomorrow's demo more than anyone.", null];
  }
  if (suspectId === 'dsouza') {
    if (clueId === 'C12' && (heard.has('S07') || heard.has('S08'))) return ["That master key ledger confirms it: 4:10 PM only. By the time I\nopened the Robotics Lab to clean, the core had already vanished.", heard.has('S07') ? 'S07' : 'S08'];
    if (clueId === 'C13') return ["Yes — see how the camera freezes between 3:41 and 3:52? That is\nwhen someone was inside. And that 4:08 figure ran right past my door.", null];
    if (nervousness >= 0.45) return ["I am only trying to help, Detective. Check my 4:10 key ledger on the\ncounter instead of accusing the person who raised the alarm.", null];
    return ["I only handle lab upkeep, Detective. My key log at the staff\ncounter accounts for every minute I held the master key.", null];
  }
  // Kabir (not yet cracked)
  if (clueId === 'C13') return ["A frozen camera stream and a blurry jacket silhouette at 4:08?\nHalf the school wears dark jackets, Detective. That proves nothing.", null];
  if (nervousness >= 0.45) return ["Putting random scraps under my nose won't change anything.\nCome back when you actually have proof that connects to me.", null];
  return ["Throwing random evidence at me proves nothing, Detective.\nYou haven't caught me in a single lie.", null];
}

// presentEvidence(suspectId, clueId, state) rules (state: heardStatements Set, contradictionsFound Set, partialEvidence {Xid: Set}):
//  Only for kabir. For each CONTRADICTION whose statementId is in heardStatements AND clueId is in requiredClues:
//   - already found -> replay confessionLine (amber)
//   - requiredClues.length === 1 -> record + crack
//   - else add clueId to partialEvidence[X]; if all required present -> record + crack; else show partialHints[clueId] ("NEEDS CORROBORATING CLUE")
//  Otherwise -> getCalmDeflection(...). A crack never happens if the matching statement has not been heard first.
//  Crack = amber flash (alpha .45 fading), crack stinger, confession typed in amber, nervousness raise + floor, kabirCracked when all 3 found.
// Accusation: needs all 3 contradictions found (else "You still haven't broken three concrete contradictions yet..."), then timeline puzzle,
//  then (if target === 'kabir') accusationVerified -> go to Locker 14 keypad. Wrong suspect -> "Your timeline holds up, Detective, but the evidence contradicts Kabir Mehta — not <name>. Confront Kabir to close the case."

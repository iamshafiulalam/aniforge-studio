"""Automatic Story Understanding Engine (English + Bangla).

Word-boundary safe matching fixes false substring hits (e.g., Bangla "চাচা" no longer
matches "চা"/kitchen). Extracts:
- True story title (skips metadata labels like "গল্পের নাম:" and "সমাপ্ত।")
- Exact unique cast with appearance hints (age, gender, clothing color/type)
- Alias merging when the story reveals two labels are the same character
  (e.g., "বয়স্ক লোক" = "বাবা" in white panjabi)
- Chronological scene locations, time of day, weather, props, actions, emotions
- Per-scene character presence (`alone`, `emptySeat`, `villagersArrive`) & dramatic cues
  (`lightsOut`, `busMoving`, `phoneRinging`, `holdingPhoto`, `unconscious`, `lookingOut`)
"""
import re
from typing import Any

NUMBER_WORDS = {
    "one": 1, "a": 1, "an": 1, "একজন": 1, "একটি": 1, "এক": 1,
    "two": 2, "দুইজন": 2, "দুই": 2, "দুজন": 2, "দুটি": 2,
    "three": 3, "তিনজন": 3, "তিন": 3, "তিনটি": 3,
    "four": 4, "চারজন": 4, "চার": 4, "চারটি": 4,
    "five": 5, "পাঁচজন": 5, "পাঁচ": 5, "পাঁচটি": 5,
    "six": 6, "ছয়জন": 6, "ছয়": 6, "ছয়জন": 6,
    "seven": 7, "সাতজন": 7,
    "eight": 8, "আটজন": 8,
}

# Metadata speaker labels that are NEVER characters
METADATA_LABELS = {
    "narrator", "narration", "scene", "title", "story", "story name", "note", "voice", "end", "the end",
    "কথক", "দৃশ্য", "গল্প", "গল্পের নাম", "শিরোনাম", "কাহিনি", "কাহিনী", "লেখক", "সমাপ্ত", "সমাপ্ত।", "শেষ",
}

# Location rules (specific before general; short ambiguous words require exact token match!)
LOCATION_RULES: list[tuple[str, list[str]]] = [
    ("graveyard_night", ["graveyard", "cemetery", "কবরস্থান", "কবরস্থানের", "কবরের", "শ্মশান"]),
    ("train_station", ["train station", "railway station", "platform", "train", "রেলস্টেশন", "স্টেশন", "স্টেশনে", "প্ল্যাটফর্ম", "প্ল্যাটফর্মে", "ট্রেন", "রেল"]),
    ("hospital", ["hospital", "clinic", "ward", "emergency", "হাসপাতাল", "হাসপাতালে", "ক্লিনিক", "রোগী", "ওয়ার্ড"]),
    ("corridor_night", ["corridor", "hallway", "veranda", "stairs", "করিডর", "করিডরে", "বারান্দা", "সিঁড়ি", "হলঘর"]),
    ("mosque_night", ["mosque", "mazar", "temple", "মসজিদ", "মসজিদে", "মাজার", "মন্দির"]),
    ("tailor_shop", ["tailor", "sewing", "দরজি", "দরজির", "টেইলার্স", "সেলাই"]),
    ("tea_stall", ["tea stall", "tea shop", "cafe", "চায়ের দোকান", "চায়ের দোকান", "টি স্টল"]),
    ("bridge_night", ["bridge", "সেতু", "ব্রিজ", "পুল"]),
    ("bus_interior", [
        "inside the bus", "on the bus", "back seat", "next seat", "passenger", "driver", "bus window",
        "বাসের ভেতরে", "বাসের ভেতর", "বাসের ভিতরে", "পেছনের সিটে", "পাশের সিটে", "বাসে উঠে",
        "বাস চলতে", "ড্রাইভার", "বাস থামান", "সিট খালি", "জানালার বাইরে", "বাসের আলো", "সব আলো নিভে",
    ]),
    ("bus_stop_night", [
        "bus stop", "waiting for the bus", "wait for the bus", "last bus",
        "বাস স্টপ", "অপেক্ষার পর", "শেষ বাসে", "শেষ বাস", "আজ রাতেও কিন্তু বাস", "বাসটা এলে", "বাস আসবে",
    ]),
    ("bus_exterior", [
        "old bus", "bus stopped", "got off the bus", "ran off the bus", "bus was gone", "bus disappeared",
        "বাস এসে থামল", "পুরোনো বাস", "বাস থেকে নেমে", "বাসটা আর সেখানে নেই", "দৌড়ে বাস থেকে", "দৌড়ে বাস থেকে",
    ]),
    ("horror_house_int", [
        "inside the old house", "inside the haunted", "dark hall", "creaky stairs", "old room", "ghost room",
        "পুরোনো বাড়ির ভিতরে", "পুরোনো বাড়ির ভেতরে", "ভুতুড়ে ঘরের", "অন্ধকার ঘর",
    ]),
    ("horror_house_ext", [
        "old house", "haunted house", "abandoned house", "mansion", "zamindar", "ghost house",
        "পুরোনো বাড়ি", "ভুতুড়ে বাড়ি", "পরিত্যক্ত বাড়ি", "জমিদার বাড়ি", "হানা বাড়ি",
    ]),
    ("classroom", [
        "classroom", "class room", "blackboard", "chalk", "lesson", "lecture", "teacher teaches", "teaching", "desks",
        "ক্লাসরুম", "শ্রেণিকক্ষ", "ব্ল্যাকবোর্ড", "ক্লাসে", "পড়াচ্ছেন",
    ]),
    ("school_gate", ["school gate", "gate of the school", "arrives at school", "entered school", "স্কুল গেট", "স্কুলের গেট", "বিদ্যালয়ের ফটক"]),
    ("school_road", ["to school", "for school", "school road", "walks to school", "walking to school", "স্কুলে যা", "স্কুলের রাস্তা", "বিদ্যালয়ে"]),
    ("village_pond", ["pond", "pukur", "ghat", "পুকুর", "ঘাট"]),
    ("village_road", [
        "village", "villagers", "hut", "mud road", "paddy", "roadside",
        "গ্রামের মানুষ", "রাস্তার পাশে", "গ্রাম", "গ্রামের", "কুঁড়েঘর", "মাটির রাস্তা",
    ]),
    ("forest_night", ["dark forest", "jungle", "woods", "haunted forest", "গভীর বন", "জঙ্গল", "অন্ধকার বন"]),
    ("rainy_street", ["rainy street", "heavy rain", "in the rain", "umbrella", "বৃষ্টি", "বৃষ্টির রাস্তা"]),
    ("city_street", ["city", "street", "road", "traffic", "shop", "market", "শহর", "রাস্তা", "বাজার", "দোকান"]),
    ("living_room", ["living room", "sofa", "spent time together", "spend time together", "family", "বসার ঘর", "পরিবার", "সোফা"]),
    ("bedroom", ["bedroom", "bed", "sleep", "pillow", "শোবার ঘর", "বিছানা", "ঘুম"]),
    ("kitchen", ["kitchen", "cooking", "tea stall", "making tea", "রান্নাঘর", "চা খা", "এক কাপ চা", "গরম চা", "রান্না"]),
    ("office", ["office", "computer", "laptop", "meeting", "desk work", "অফিস", "কম্পিউটার", "মিটিং"]),
    ("riverside", ["river", "boat", "নদী", "নৌকা", "নদীর পাড়"]),
    ("park", ["park", "garden", "bench", "playground", "field", "পার্ক", "বাগান", "মাঠ", "খেলার মাঠ"]),
]

PROP_RULES: list[tuple[str, list[str]]] = [
    ("bag", ["bag", "backpack", "school bag", "satchel", "ব্যাগ", "স্কুল ব্যাগ"]),
    ("book", ["book", "notebook", "diary", "books", "বই", "খাতা", "ডায়েরি"]),
    ("phone", ["phone", "mobile", "phone call", "ringing", "ফোন", "ফোনে", "মোবাইল", "কল এল"]),
    ("door", ["door", "knock", "open the door", "দরজা", "কড়া"]),
    ("desk", ["desk", "desks", "student desk", "ডেস্ক"]),
    ("chair", ["chair", "chairs", "চেয়ার"]),
    ("blackboard", ["blackboard", "chalk", "ব্ল্যাকবোর্ড", "চক"]),
    ("table", ["table", "dining", "টেবিল"]),
    ("sofa", ["sofa", "couch", "সোফা"]),
    ("lamp", ["lamp", "ল্যাম্প"]),
    ("lantern", ["lantern", "torch", "flashlight", "লণ্ঠন", "হারিকেন", "টর্চ"]),
    ("candle", ["candle", "মোমবাতি"]),
    ("bed", ["bed", "বিছানা"]),
    ("bus", ["bus", "বাস", "বাসটা", "বাসে"]),
    ("car", ["car", "taxi", "গাড়ি"]),
    ("cup", ["cup", "coffee", "mug", "warm tea", "cup of tea", "কাপ", "চা খা", "গরম চা"]),
    ("food_plate", ["food", "eat", "meal", "rice", "dinner", "breakfast", "খাবার", "ভাত"]),
    ("clock", ["clock", "midnight", "watch", "ঘড়ি", "বারোটা"]),
    ("mirror", ["mirror", "reflection", "আয়না"]),
    ("key", ["key", "lock", "চাবি", "তালা"]),
    ("umbrella", ["umbrella", "ছাতা"]),
    ("rose", ["rose", "flower", "গোলাপ", "ফুল"]),
    ("letter", ["letter", "envelope", "note", "চিঠি", "খাম"]),
    ("old_photo", ["old photo", "photograph", "picture", "পুরোনো ছবি", "ছবিটাতে", "ছবির পেছনে", "ছবি"]),
    ("computer", ["computer", "laptop", "screen", "কম্পিউটার", "ল্যাপটপ"]),
    ("bench", ["bench", "বেঞ্চ"]),
]

ACTION_RULES: list[tuple[str, list[str]]] = [
    ("unconscious", ["unconscious", "fainted", "collapsed", "অজ্ঞান", "অজ্ঞান অবস্থায়", "অজ্ঞান অবস্থায়"]),
    ("phone_call", ["phone rang", "answered the phone", "call came", "ফোনে", "কল এল", "ফোনটা ধরল"]),
    ("hold_photo", ["holding a photo", "looking at the photo", "old photo", "ছবির পেছনে", "ধরা ছিল একটা পুরোনো ছবি", "ছবিটাতে"]),
    ("run", ["run", "running", "ran", "rush", "flee", "escape", "দৌড়", "দৌড়ে", "দৌড়ে", "পালিয়ে"]),
    ("scared", [
        "scared", "afraid", "terrified", "trembl", "scream", "fear", "ghost", "shadow",
        "ভয়", "ভয়", "আতঙ্ক", "কাঁপ", "বুক কেঁপে", "হাত-পা ঠান্ডা", "মারা গেছে", "মারা গেছেন", "ভূত", "ছায়া",
    ]),
    ("surprise", ["surprised", "shocked", "gasp", "suddenly", "অবাক", "হঠাৎ", "চমকে"]),
    ("sit", ["sit", "sitting", "sat", "seated", "back seat", "next seat", "সিটে বসে", "বসে আছে", "বসে পড়ল", "বসে পড়ল", "বসল"]),
    ("walk", ["walk", "walking", "walked", "stroll", "go to", "goes to", "heading to", "entered", "enter", "approach", "হাঁট", "হেঁটে", "যাচ্ছে", "ঢুক", "প্রবেশ"]),
    ("teach", ["teach", "teaching", "teaches", "explain", "explains", "lesson", "পড়াচ্ছেন", "বোঝাচ্ছেন", "শেখাচ্ছেন"]),
    ("write_board", ["writes on", "wrote on", "blackboard", "chalk", "ব্ল্যাকবোর্ডে লিখ"]),
    ("wave", ["wave", "waved", "hello", "goodbye", "bye", "হাত নাড়", "হ্যালো", "বিদায়"]),
    ("point", ["point", "pointed", "shows", "showed", "দেখাল", "ইশারা"]),
    ("hold_lantern", ["lantern", "torch", "flashlight", "লণ্ঠন", "হারিকেন", "টর্চ"]),
    ("look_around", ["look around", "searched", "peered", "looked back", "turned", "জানালার বাইরে", "পেছনে তাকাতেই", "মাথা ঘুরিয়ে", "মাথা ঘুরিয়ে", "চারপাশে তাকা", "খেয়াল করল", "খেয়াল করল"]),
    ("think", ["think", "thought", "wonder", "remember", "ভাব", "চিন্তা"]),
    ("hug", ["hug", "embrace", "comfort", "জড়িয়ে"]),
    ("sad", ["cry", "cried", "tears", "lonely", "miss", "ভুলেই গেছিস", "কাঁদ", "দুঃখ"]),
    ("talk", ["talk", "talked", "speak", "spoke", "said", "says", "asked", "replied", "answered", "chat", "laugh", "কথা বল", "বলল", "জিজ্ঞাসা", "উত্তর", "হাস"]),
]

HORROR_KEYWORDS = [
    "haunted", "ghost", "horror", "creepy", "cemetery", "graveyard", "died", "dead",
    "ভুতুড়ে", "ভুতুড়ে", "ভূত", "আতঙ্ক", "মারা গেছে", "মারা গেছেন", "কবরস্থান",
    "বুক কেঁপে", "হাত-পা ঠান্ডা", "আলো নিভে গেল", "বারোটা", "ভয়", "ভয়", "শেষ বাস",
]


def _normalize_bn(s: str) -> str:
    # Normalize Bangla combining nukta variants (য়/য়, ড়/ড়, ঢ়/ঢ়) for reliable matching
    return (
        s.replace("\u09df", "\u09af\u09bc")
        .replace("\u09dc", "\u09a1\u09bc")
        .replace("\u09dd", "\u09a2\u09bc")
        .strip()
    )


def _kw_match(text_low: str, kw: str) -> bool:
    kw_n = _normalize_bn(kw.lower())
    t_n = _normalize_bn(text_low)
    if " " in kw_n or len(kw_n) >= 4:
        return kw_n in t_n
    # Short word (like "tea" or "চা" or "car" or "bus") — require word boundary!
    return bool(re.search(rf"(?<![A-Za-z\u0980-\u09FF]){re.escape(kw_n)}(?![A-Za-z\u0980-\u09FF])", t_n))


def detect_language(text: str, hint: str = "auto") -> str:
    if hint in ("bn", "en", "bn-en"):
        return hint
    has_bn = bool(re.search(r"[\u0980-\u09FF]", text))
    has_en = bool(re.search(r"[A-Za-z]", text))
    if has_bn and has_en:
        return "bn-en"
    return "bn" if has_bn else "en"


def extract_story_title(script_text: str) -> str | None:
    m = re.search(r"(?m)^(?:গল্পের নাম|শিরোনাম|title|story name)\s*:\s*(.+)$", script_text, flags=re.I)
    return m.group(1).strip() if m else None


def split_sentences(text: str) -> list[str]:
    clean = re.sub(r"\r\n?", "\n", text.strip())
    if not clean:
        return []
    out: list[str] = []
    for ln in [x.strip() for x in clean.split("\n") if x.strip()]:
        # Skip standalone title / end metadata lines
        if re.match(r"^(?:গল্পের নাম|শিরোনাম|লেখক|title|story name)\s*:", ln, flags=re.I):
            continue
        if _normalize_bn(ln).rstrip(".।! ") in {"সমাপ্ত", "শেষ", "the end", "end"}:
            continue
        out.append(ln)
    return out


# Universal procedural world themes (used when story takes place in ANY global setting!)
PROCEDURAL_WORLD_RULES: list[tuple[str, str, list[str]]] = [
    ("space", "মহাশূন্য / গ্রহ", ["space", "planet", "mars", "astronaut", "rocket", "spaceship", "galaxy", "moon surface", "মহাশূন্য", "মহাকাশ", "মহাকাশযান", "মঙ্গল গ্রহ", "নভোচারী", "রকেট"]),
    ("snow", "বরফের পাহাড়", ["snow", "snowy", "himalaya", "mountain peak", "blizzard", "ice", "glacier", "বরফ", "হিমালয়", "হিমালয়", "তুষার", "তুষারপাত", "পাহাড়ের চূড়া"]),
    ("desert", "মরুভূমি", ["desert", "sahara", "camel", "sand dune", "pyramid", "মরুভূমি", "মরুভূমিতে", "উট", "বালু", "পিরামিড"]),
    ("ocean", "সমুদ্রতল", ["underwater", "submarine", "deep sea", "ocean floor", "coral", "সমুদ্রতল", "সমুদ্রের নিচে", "সাবমেরিন"]),
    ("beach", "সমুদ্রসৈকত", ["beach", "sea shore", "island", "ocean wave", "coxs bazar", "cox's bazar", "সমুদ্রসৈকত", "সৈকত", "দ্বীপ", "কক্সবাজার", "সাগরপাড়"]),
    ("castle", "রাজপ্রাসাদ", ["castle", "palace", "king", "queen", "kingdom", "throne", "prince", "princess", "রাজপ্রাসাদ", "প্রাসাদ", "রাজা", "রানি", "রাজকুমার", "রাজ্য", "দুর্গ"]),
    ("cave", "অন্ধকার গুহা", ["cave", "cavern", "underground", "tunnel", "গুহা", "গুহায়", "গুহায়", "সুড়ঙ্গ"]),
    ("wedding", "বিয়ের আসর", ["wedding", "marriage", "bride", "groom", "বিয়ে", "বিয়ে", "বিয়ের আসর", "বর", "কনে"]),
    ("airplane", "আকাশযাত্রা", ["airplane", "aeroplane", "flight", "airport", "pilot", "plane", "উড়োজাহাজ", "বিমান", "ফ্লাইট", "বিমানবন্দর", "পাইলট"]),
    ("stadium", "খেলার মাঠ", ["cricket", "football", "match", "stadium", "goal", "tournament", "ক্রিকেট", "ফুটবল", "স্টেডিয়াম", "ম্যাচ", "খেলা"]),
    ("courtroom", "আদালত", ["court", "judge", "lawyer", "trial", "verdict", "আদালত", "বিচারক", "উকিল", "মামলা"]),
    ("police_station", "পুলিশ স্টেশন", ["police station", "jail", "prison", "detective", "থানা", "পুলিশ স্টেশন", "জেল", "কারাগার"]),
    ("market", "বাজার", ["bazaar", "bazar", "market", "haat", "হাট", "বাজার", "বাজারে"]),
    ("fire", "আগুন", ["fire", "burning", "flames", "inferno", "আগুন", "জ্বলছে", "দাবানল"]),
    ("jungle", "গভীর জঙ্গল", ["rainforest", "amazon", "safari", "wild jungle", "lion", "tiger", "বাঘ", "সিংহ", "গভীর জঙ্গল", "অ্যামাজন"]),
]


def detect_procedural_world(text: str) -> dict[str, str] | None:
    low = text.lower()
    for theme, label, kws in PROCEDURAL_WORLD_RULES:
        if any(_kw_match(low, k) for k in kws):
            return {"theme": theme, "signText": label}
    return None


def detect_location(text: str, fallback: str = "park") -> str:
    low = text.lower()
    for loc, kws in LOCATION_RULES:
        if any(_kw_match(low, k) for k in kws):
            return loc
    if detect_procedural_world(text):
        return "procedural"
    return fallback


def detect_time_of_day(text: str, default: str = "day") -> str:
    low = text.lower()
    if any(_kw_match(low, k) for k in ["next morning", "morning", "sunrise", "early morning", "পরদিন সকালে", "সকালে", "সকাল", "ভোর"]):
        return "morning"
    # Don't flip to night when merely referencing "last night" ("কাল রাতে") on a morning photo note!
    if any(_kw_match(low, k) for k in ["কাল রাতে", "last night"]):
        return default
    if any(_kw_match(low, k) for k in ["midnight", "haunted", "ghost", "horror", "moonlight", "old house", "graveyard", "বারোটা", "ভুতুড়ে", "অন্ধকার", "মাঝরাত", "রাত", "রাতে", "রাতের", "কবরস্থান"]):
        return "night"
    if any(_kw_match(low, k) for k in ["storm", "thunder", "lightning", "ঝড়", "বজ্রপাত"]):
        return "storm"
    if any(_kw_match(low, k) for k in ["evening", "sunset", "dusk", "সন্ধ্যা", "বিকেল"]):
        return "evening"
    if any(_kw_match(low, k) for k in ["night", "dark"]):
        return "night"
    return default


def detect_weather(text: str, style: str = "CARTOON_2D", time_of_day: str = "day") -> str:
    low = text.lower()
    if any(_kw_match(low, k) for k in ["storm", "thunder", "lightning", "ঝড়"]):
        return "storm"
    if any(_kw_match(low, k) for k in ["rain", "rainy", "drizzle", "umbrella", "বৃষ্টি"]):
        return "rain"
    if (style == "DARK_HORROR" and time_of_day == "night") or any(_kw_match(low, k) for k in ["fog", "mist", "haunted", "ghost", "কুয়াশা", "কবরস্থান"]):
        return "fog"
    return "clear"


def detect_props(text: str, location: str) -> list[str]:
    low = text.lower()
    found: list[str] = []
    for prop, kws in PROP_RULES:
        if any(_kw_match(low, k) for k in kws) and prop not in found:
            found.append(prop)
    if location == "classroom":
        for p in ("desk", "chair"):
            if p not in found:
                found.append(p)
    elif location == "school_road" and "student" in low and "bag" not in found:
        found.append("bag")
    elif location in ("horror_house_ext", "horror_house_int") and "lantern" not in found:
        found.append("lantern")
    # Never place an exterior car prop inside a bus interior!
    if location == "bus_interior":
        found = [p for p in found if p not in ("car", "bus")]
    return found


def detect_action(text: str) -> str:
    low = text.lower()
    for act, kws in ACTION_RULES:
        if any(_kw_match(low, k) for k in kws):
            return act
    return "idle"


def detect_emotion(text: str, style: str = "CARTOON_2D") -> str:
    low = text.lower()
    if any(_kw_match(low, k) for k in ["scared", "afraid", "terrified", "fear", "creepy", "ghost", "shadow", "scream", "ভয়", "ভয়", "আতঙ্ক", "বুক কেঁপে", "হাত-পা ঠান্ডা", "কাঁপা হাতে", "কবরস্থান", "মারা গেছে"]):
        return "scared"
    if any(_kw_match(low, k) for k in ["surprised", "shocked", "suddenly", "amazing", "অবাক", "হঠাৎ", "চমকে"]):
        return "surprised"
    if any(_kw_match(low, k) for k in ["happy", "smile", "smiled", "laugh", "joy", "excited", "fun", "together", "glad", "খুশি", "হাস", "আনন্দ"]):
        return "happy"
    if any(_kw_match(low, k) for k in ["angry", "shout", "mad", "furious", "রাগ", "চিৎকার"]):
        return "angry"
    if any(_kw_match(low, k) for k in ["sad", "cry", "cried", "lonely", "sorry", "tears", "দুঃখ", "কাঁদ", "ভুলেই গেছিস"]):
        return "sad"
    if any(_kw_match(low, k) for k in ["wonder", "curious", "mystery", "secret", "strange", "চেনা চেনা", "রহস্য", "কৌতূহল", "অদ্ভুত"]):
        return "curious"
    if any(_kw_match(low, k) for k in ["worried", "nervous", "anxious", "দুশ্চিন্তা"]):
        return "worried"
    if style == "DARK_HORROR":
        return "worried"
    return "neutral"


def _parse_count(word: str) -> int:
    return NUMBER_WORDS.get(word.lower(), int(word) if word.isdigit() else 1)


def _strip_speaker_prefix(line: str) -> tuple[str | None, str]:
    m = re.match(r"^([^:\n]{1,28}):\s*(.+)$", line.strip())
    if not m:
        return None, line.strip()
    return m.group(1).strip(), m.group(2).strip()


def extract_cast(script_text: str, style: str = "CARTOON_2D") -> list[dict[str, Any]]:
    """Dynamically determine exact required characters with alias merging & clothing hints."""
    norm_all = _normalize_bn(script_text)
    low = norm_all.lower()
    cast: list[dict[str, Any]] = []

    def add_char(name: str, role: str, body_type: str, gender: str = "male", accessories: list[str] | None = None, outfit_hint: str | None = None, outfit_color_hint: str | None = None, aliases: list[str] | None = None):
        cast.append({
            "name": name,
            "role": role,
            "bodyType": body_type,
            "gender": gender,
            "accessories": list(accessories or []),
            "outfitHint": outfit_hint,
            "outfitColorHint": outfit_color_hint,
            "aliases": list(aliases or []),
        })

    # 1. Explicit Teacher + N Students pattern
    m_teacher = re.search(r"(\d+|one|two|a|একজন)?\s*(?:teacher|professor|sir|madam|শিক্ষক|শিক্ষিকা)", low)
    m_students = re.search(r"(\d+|one|two|three|four|five|six|seven|eight|একজন|দুইজন|তিনজন|চারজন|পাঁচজন|ছয়জন)?\s*(?:students?|pupils?|ছাত্র|শিক্ষার্থী|ছাত্রী)", low)
    if m_teacher and m_students:
        n_t = _parse_count(m_teacher.group(1)) if m_teacher.group(1) else 1
        n_s = max(1, min(_parse_count(m_students.group(1)) if m_students.group(1) else 5, 10))
        for i in range(n_t):
            add_char("Teacher" if n_t == 1 else f"Teacher {i+1}", "teacher", "teacher", "male", ["glasses"], "shirt_tie")
        student_names = ["Rafi", "Mina", "Tariq", "Nadia", "Imran", "Sadia", "Kamal", "Farhana", "Nabil", "Riya"]
        for i in range(n_s):
            g = "female" if i % 2 == 1 else "male"
            add_char(student_names[i % len(student_names)], "student", "teen" if i % 2 == 0 else "child", g, ["school_bag"], "school_uniform")
        return cast

    # 2. Check explicit "Speaker: dialogue" labels (ignoring metadata like কথক / গল্পের নাম!)
    seen_labels: list[str] = []
    for ln in script_text.split("\n"):
        lbl, _ = _strip_speaker_prefix(ln)
        if not lbl:
            continue
        ln_norm = _normalize_bn(lbl).lower()
        if ln_norm in METADATA_LABELS:
            continue
        if ln_norm not in [_normalize_bn(x).lower() for x in seen_labels]:
            seen_labels.append(lbl)

    if seen_labels:
        # Merge reveal aliases: if both "বয়স্ক লোক" (old man) and "বাবা" (father) appear, and text reveals they are the same person!
        has_elder_label = next((x for x in seen_labels if any(k in _normalize_bn(x).lower() for k in ["বয়স্ক", "বৃদ্ধ", "old man", "elder"])), None)
        has_father_label = next((x for x in seen_labels if any(k in _normalize_bn(x).lower() for k in ["বাবা", "আব্বা", "father"])), None)
        reveal_same = any(k in low for k in ["এ যে তার বাবা", "তার বাবার মতো", "his father", "turned out to be his father"])

        if has_elder_label and has_father_label and reveal_same:
            merged_labels = []
            for x in seen_labels:
                if x == has_elder_label:
                    continue
                merged_labels.append(x)
            seen_labels = merged_labels

        for i, nm in enumerate(seen_labels[:10]):
            nml = _normalize_bn(nm).lower()
            is_female = any(x in nml for x in ["mina", "meena", "sadia", "nadia", "rina", "farhana", "mother", "mom", "girl", "sister", "grandmother", "dadi", "nani", "মিনা", "রিনা", "মা", "সাদিয়া", "নাদিয়া", "দাদি", "নানি", "বৃদ্ধা", "মেয়ে"])
            is_elder = any(x in nml for x in ["বাবা", "আব্বা", "বয়স্ক", "বৃদ্ধ", "বৃদ্ধা", "চাচা", "দাদু", "নানা", "দাদি", "নানি", "father", "old man", "old woman", "elder", "uncle", "grandfather", "grandmother"])
            is_ghost = any(x in nml for x in ["ভূত", "প্রেত", "ছায়ামূর্তি", "ছায়ামূর্তি", "ghost", "shadow", "spirit"])
            is_doctor = any(x in nml for x in ["ডাক্তার", "doctor", "dr."])
            is_police = any(x in nml for x in ["পুলিশ", "police", "inspector", "ওসি"])
            is_child = any(x in nml for x in ["শিশু", "বাচ্চা", "ছেলে", "মেয়ে", "child", "kid", "boy", "girl", "মন্টু"])
            aliases = []
            outfit_hint = "casual_tee"
            outfit_col = None
            accs: list[str] = []

            if is_ghost:
                role = "ghost"
                bt = "slim"
                outfit_hint = "jacket"
                outfit_col = "#0d0b14"
            elif is_doctor:
                role = "doctor"
                bt = "adult_female" if is_female else "adult_male"
                outfit_hint = "jacket"
                outfit_col = "#f1f5f9"
                accs.append("glasses")
            elif is_police:
                role = "police"
                bt = "adult_male"
                outfit_hint = "shirt_tie"
                outfit_col = "#36454f"
            elif is_elder:
                role = "elder"
                bt = "elder"
                if not is_female:
                    accs.append("mustache")
                if any(k in low for k in ["সাদা পাঞ্জাবি", "white panjabi", "white kurta"]):
                    outfit_hint = "kurta"
                    outfit_col = "#f1eee6"
                elif is_female:
                    outfit_hint = "saree"
                    outfit_col = "#c25b56" if "লাল শাড়ি" in low else "#6b705c"
                elif "পাঞ্জাবি" in low or "panjabi" in low or "kurta" in low:
                    outfit_hint = "kurta"
                if has_elder_label and has_father_label and reveal_same:
                    aliases.extend([has_elder_label, "বয়স্ক লোক", "বয়স্ক লোক", "চাচা", "লোকটা"])
            else:
                role = "protagonist" if i == 0 else "friend"
                bt = "child" if is_child else ("adult_female" if is_female else ("teen" if any(k in low for k in ["student", "school", "ছাত্র"]) else "adult_male"))
                if any(k in low for k in ["school", "ছাত্র"]) and "bag" in low:
                    accs.append("school_bag")
                if style == "DARK_HORROR" and any(k in low for k in ["lantern", "লণ্ঠন", "হারিকেন", "টর্চ"]) and i == 0:
                    accs.append("lantern")
                if style == "DARK_HORROR":
                    outfit_hint = "jacket"

            add_char(nm, role, bt, "female" if is_female else "male", accs, outfit_hint, outfit_col, aliases)
        return cast

    # 3. Family pattern (mother, father, child)
    has_mom = any(_kw_match(low, k) for k in ["mother", "mom", "amma", "মা"])
    has_dad = any(_kw_match(low, k) for k in ["father", "dad", "baba", "abba", "বাবা"])
    has_child = any(_kw_match(low, k) for k in ["child", "son", "daughter", "kid", "boy", "girl", "সন্তান", "ছেলে", "মেয়ে", "শিশু"])
    if (has_mom and has_dad) or (has_mom and has_child) or (has_dad and has_child):
        if has_mom:
            add_char("Mother", "mother", "adult_female", "female", [], "saree")
        if has_dad:
            add_char("Father", "father", "adult_male", "male", ["mustache"], "kurta")
        if has_child:
            is_girl = any(_kw_match(low, k) for k in ["daughter", "girl", "মেয়ে"])
            add_char("Child", "child", "child", "female" if is_girl else "male", [], "casual_tee")
        return cast

    # 4. Count patterns like "two friends", "two characters"
    m_group = re.search(
        r"\b(one|two|three|four|five|six|\d+|একজন|দুইজন|দুজন|তিনজন|চারজন|পাঁচজন)\s+"
        r"(friends?|characters?|boys?|girls?|brothers?|sisters?|explorers?|travelers?|men|women|people|kids?|students?|বন্ধু|চরিত্র|ছেলে|মেয়ে|ছাত্র)\b",
        low,
    )
    if m_group:
        count = max(1, min(_parse_count(m_group.group(1)), 8))
        noun = m_group.group(2)
        is_student = "student" in noun or "ছাত্র" in noun or "school" in low
        is_horror = style == "DARK_HORROR" or any(_kw_match(low, k) for k in ["old house", "haunted", "ভুতুড়ে"])
        default_names = ["Arif", "Nabil", "Rafi", "Sami", "Tanim", "Fahim", "Shuvo", "Omar"] if noun in ("boy", "boys", "men", "brother", "brothers") else ["Rina", "Mina", "Tariq", "Sadia", "Nadia", "Kamal", "Farhana", "Imran"]
        for i in range(count):
            g = "female" if (noun in ("girl", "girls", "sister", "sisters", "woman", "women", "মেয়ে") or (noun not in ("boy", "boys", "men", "brother", "brothers") and i % 2 == 1)) else "male"
            bt = "teen" if is_student or "friend" in noun or "kid" in noun else ("adult_female" if g == "female" else "adult_male")
            acc = []
            if is_student or "bag" in low or "স্কুল ব্যাগ" in low:
                acc.append("school_bag")
            if is_horror and any(_kw_match(low, k) for k in ["lantern", "লণ্ঠন", "হারিকেন"]) and i == 0:
                acc.append("lantern")
            outfit = "school_uniform" if is_student else ("jacket" if is_horror else ("salwar" if g == "female" else "casual_tee"))
            role = "student" if is_student else ("friend" if "friend" in noun else "character")
            nm = "Student" if (count == 1 and is_student) else default_names[i % len(default_names)]
            add_char(nm, role, bt, g, acc, outfit)
        return cast

    # 5. Single student fallback
    if any(_kw_match(low, k) for k in ["student", "schoolboy", "schoolgirl", "ছাত্র", "ছাত্রী", "শিক্ষার্থী"]):
        g = "female" if any(_kw_match(low, k) for k in ["girl", "she", "ছাত্রী", "মেয়ে"]) else "male"
        add_char("Student", "student", "teen", g, ["school_bag"], "school_uniform")
        return cast

    # 6. Capitalized English proper names fallback
    stop = {"The", "This", "That", "Then", "When", "Where", "Once", "One", "Two", "Three", "Inside", "Outside", "Night", "Morning", "Evening", "School", "Village", "City", "Mother", "Father", "Teacher", "Suddenly", "After", "Before", "They", "There", "Here", "Soon"}
    caps = re.findall(r"\b([A-Z][a-z]{2,14})\b", script_text)
    likely = [w for w in dict.fromkeys(caps) if w not in stop][:3]
    if likely:
        for i, nm in enumerate(likely):
            g = "female" if nm.lower() in {"mina", "meena", "sadia", "nadia", "rina", "riya", "anika", "fatima", "emma", "sarah", "maya"} else "male"
            add_char(nm, "protagonist" if i == 0 else "supporting", "adult_female" if g == "female" else "adult_male", g, [], "jacket" if style == "DARK_HORROR" else "casual_tee")
        return cast

    add_char("Ayan", "protagonist", "adult_male", "male", [], "jacket" if style == "DARK_HORROR" else "casual_tee")
    return cast


def parse_dialogue_line(sentence: str, cast_ids: list[dict[str, Any]]) -> dict[str, Any]:
    """Identify whether a sentence is narration or spoken by a specific character (with alias matching)."""
    lbl, spoken = _strip_speaker_prefix(sentence)
    if lbl:
        lbl_norm = _normalize_bn(lbl).lower()
        if lbl_norm in METADATA_LABELS:
            # Check quoted speech inside narration
            q = re.search(r'["“]([^"”]+)["”]', spoken)
            if q and cast_ids:
                # If narration quotes a ghost/father note, treat cleanly as narration subtitle without fake lip flap
                return {"isNarration": True, "speakerId": "narrator", "speakerName": "Narrator", "text": spoken}
            return {"isNarration": True, "speakerId": "narrator", "speakerName": "Narrator", "text": spoken}
        for c in cast_ids:
            names = [c["name"]] + list(c.get("aliases") or [])
            if any(_normalize_bn(n).lower() == lbl_norm for n in names):
                return {"isNarration": False, "speakerId": c["id"], "speakerName": c["name"], "text": spoken}

    q = re.search(r'["“]([^"”]+)["”]', sentence)
    if q and cast_ids:
        low = _normalize_bn(sentence).lower()
        for c in cast_ids:
            if _normalize_bn(c["name"]).lower() in low:
                return {"isNarration": False, "speakerId": c["id"], "speakerName": c["name"], "text": q.group(1).strip()}
        return {"isNarration": False, "speakerId": cast_ids[0]["id"], "speakerName": cast_ids[0]["name"], "text": q.group(1).strip()}

    return {"isNarration": True, "speakerId": "narrator", "speakerName": "Narrator", "text": sentence}


def analyze_story(script_text: str, language_hint: str = "auto", style: str = "CARTOON_2D") -> dict[str, Any]:
    """Run complete story understanding pass before scene/character generation."""
    language = detect_language(script_text, language_hint)
    story_title = extract_story_title(script_text)
    sentences = split_sentences(script_text)
    if not sentences:
        sentences = [script_text.strip() or "A quiet story begins."]

    low_all = _normalize_bn(script_text).lower()
    inferred_style = style
    if style == "CARTOON_2D" and any(_kw_match(low_all, k) for k in HORROR_KEYWORDS):
        inferred_style = "DARK_HORROR"

    raw_cast = extract_cast(script_text, inferred_style)
    primary_world = detect_procedural_world(script_text)
    primary_location = detect_location(script_text, "procedural" if primary_world else "park")
    primary_time = detect_time_of_day(script_text, "night" if inferred_style == "DARK_HORROR" else "day")
    primary_weather = detect_weather(script_text, inferred_style, primary_time)
    all_props = detect_props(script_text, primary_location)

    analyzed_segments: list[dict[str, Any]] = []
    current_loc = primary_location
    current_world = primary_world
    current_time = primary_time
    for idx, sent in enumerate(sentences):
        seg_low = _normalize_bn(sent).lower()
        seg_world = detect_procedural_world(sent)
        seg_loc = detect_location(sent, current_loc)
        if seg_loc == "procedural":
            current_world = seg_world or current_world or primary_world
        else:
            # Explicit handcrafted location matched
            seg_world = None
        current_loc = seg_loc
        seg_time = detect_time_of_day(sent, current_time)
        current_time = seg_time
        seg_weather = detect_weather(sent, inferred_style, seg_time)
        seg_props = detect_props(sent, seg_loc)

        # Dramatic story flags for accurate scene animation!
        lights_out = any(_kw_match(seg_low, k) for k in ["আলো নিভে গেল", "সব আলো নিভে", "lights went out", "blackout"])
        empty_seat = any(_kw_match(seg_low, k) for k in ["পাশের সিট খালি", "seat was empty", "no passenger", "আর কোনো যাত্রী ছিল না"])
        phone_ringing = any(_kw_match(seg_low, k) for k in ["ফোনে", "কল এল", "phone rang", "unknown number"])
        holding_photo = any(_kw_match(seg_low, k) for k in ["পুরোনো ছবি", "ছবিটাতে", "ছবির পেছনে", "old photo", "photograph"])
        reading_letter = any(_kw_match(seg_low, k) for k in ["চিঠি", "ডায়েরি", "ডায়েরি", "নোট", "letter", "diary", "written on"]) and not holding_photo
        unconscious = any(_kw_match(seg_low, k) for k in ["অজ্ঞান", "unconscious", "fainted"])
        alone = any(_kw_match(seg_low, k) for k in ["একা ফিরছিল", "একা", "alone"]) and not any(_kw_match(seg_low, k) for k in ["বাবা", "বয়স্ক", "লোকটা", "বন্ধু"])
        bus_moving = seg_loc == "bus_interior" and not any(_kw_match(seg_low, k) for k in ["দাঁড়িয়ে আছে", "থামল", "stopped"])

        # Per-scene character presence filter (don't blindly dump everyone in every scene!)
        lbl, _ = _strip_speaker_prefix(sent)
        lbl_norm = _normalize_bn(lbl).lower() if lbl else ""
        present_names: list[str] = []
        # Dialogue beat: include protagonist + speaker + any other mentioned cast members
        if lbl_norm and lbl_norm not in METADATA_LABELS:
            if raw_cast:
                present_names.append(raw_cast[0]["name"])
            for c in raw_cast:
                all_names = [c["name"]] + list(c.get("aliases") or [])
                if any(_normalize_bn(n).lower() == lbl_norm for n in all_names) and c["name"] not in present_names:
                    present_names.append(c["name"])
            # Keep conversation partners visible together in 2-character stories
            if len(raw_cast) == 2 and not empty_seat and not any(_kw_match(seg_low, k) for k in ["একা", "alone"]):
                for c in raw_cast:
                    if c["name"] not in present_names:
                        present_names.append(c["name"])
        elif empty_seat or alone or unconscious or phone_ringing or holding_photo or detect_action(sent) == "run":
            # Protagonist alone in this dramatic beat!
            if raw_cast:
                present_names.append(raw_cast[0]["name"])
        else:
            # Mentioned characters in narration, or default protagonist + visible scene mates
            for c in raw_cast:
                all_names = [c["name"]] + list(c.get("aliases") or [])
                if any(_normalize_bn(n).lower() in seg_low for n in all_names):
                    present_names.append(c["name"])
            if not present_names and raw_cast:
                if seg_loc == "classroom" or len(raw_cast) <= 3:
                    present_names = [c["name"] for c in raw_cast]
                else:
                    present_names = [raw_cast[0]["name"]]

        # Morning photo reveal after ghost vanishes: show protagonist only (father appears inside the sepia photo overlay!)
        if seg_time == "morning" and (holding_photo or "কাল রাতে" in seg_low or "লেখাটা" in seg_low) and raw_cast:
            present_names = [raw_cast[0]["name"]]
            if "কাল রাতে" in seg_low:
                holding_photo = True
        if seg_loc == "bus_stop_night" and idx <= 2 and raw_cast:
            present_names = [raw_cast[0]["name"]]
        if seg_loc == "bus_stop_night" and idx >= len(sentences) - 2 and raw_cast:
            # Final ominous phone call / bus arrival: Rakib stands alone on the phone!
            present_names = [raw_cast[0]["name"]]
            if "বাবা" in lbl_norm:
                phone_ringing = True

        analyzed_segments.append({
            "index": idx,
            "text": sent,
            "location": seg_loc,
            "worldSpec": current_world if seg_loc == "procedural" else None,
            "timeOfDay": seg_time,
            "weather": seg_weather,
            "props": seg_props,
            "action": detect_action(sent),
            "emotion": detect_emotion(sent, inferred_style),
            "presentNames": present_names,
            "lightsOut": lights_out,
            "emptySeat": empty_seat,
            "phoneRinging": phone_ringing,
            "holdingPhoto": holding_photo,
            "readingLetter": reading_letter,
            "unconscious": unconscious,
            "busMoving": bus_moving,
        })

    return {
        "language": language,
        "storyTitle": story_title,
        "inferredStyle": inferred_style,
        "primaryLocation": primary_location,
        "primaryTime": primary_time,
        "primaryWeather": primary_weather,
        "rawCast": raw_cast,
        "props": all_props,
        "segments": analyzed_segments,
        "sentenceCount": len(analyzed_segments),
    }

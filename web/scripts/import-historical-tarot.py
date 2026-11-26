"""Import selected openly licensed historical card images for offline use.

Requires Pillow. Importing the Marseille art also requires rsvg-convert.
Sources and output hashes are recorded in
web/public/tarot-art/historical-sources.json; reruns do not overwrite files
outside the directories owned by this importer.
"""
from argparse import ArgumentParser
from concurrent.futures import ThreadPoolExecutor, as_completed
from hashlib import sha256
from http.client import HTTPException
from io import BytesIO
from pathlib import Path
import json
import re
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request

from PIL import Image

ROOT = Path(__file__).resolve().parents[1] / "public" / "tarot-art"
WOODCUT = "e017dd5c8eb6991b53325f69c53acd9568d63201"
TAROT_CARDS = "840b84d012c6b74dc1634fa2d00d1b21f5b28093"
ARCHIVE = f"https://raw.githubusercontent.com/mixvlad/TarotCards/{TAROT_CARDS}/tarot"
SCAN_ARCHIVE = f"https://cdn.jsdelivr.net/gh/mixvlad/TarotCards@{TAROT_CARDS}/tarot"
JPEG_MIN_HEIGHT = {"rws": 850, "wirth": 850, "egyptian": 640}
PLAYING_CARDS = "fd0bc8103255def0f7656f475a56db5a80e713b6"
HEADERS = {"User-Agent": "HorosaTarotAssets/1.0 (historical card provenance)"}
MAJORS = [
    ("the_fool", "00-fool"), ("the_magician", "01-magician"),
    ("high_priestess", "02-high-priestess"), ("the_empress", "03-empress"),
    ("the_emperor", "04-emperor"), ("the_hierophant", "05-pope"),
    ("the_lovers", "06-lovers"), ("the_chariot", "07-chariot"),
    ("justice", "08-justice"), ("the_hermit", "09-hermit"),
    ("wheel_of_fortune", "10-wheel-of-fortune"), ("strength", "11-strength"),
    ("hanged_man", "12-hanged-man"), ("death", "13-death"),
    ("temperance", "14-temperance"), ("the_devil", "15-devil"),
    ("the_tower", "16-tower"), ("the_star", "17-star"),
    ("the_moon", "18-moon"), ("the_sun", "19-sun"),
    ("judgement", "20-judgement"), ("the_world", "21-world"),
]
SUITS = {"wands": "wands", "cups": "cups", "swords": "swords", "pentacles": "coins"}
COURTS = {11: "page", 12: "knight", 13: "queen", 14: "king"}


def get(url):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=45) as response:
                return response.read()
        except (OSError, HTTPException) as error:
            failed_request = isinstance(error, urllib.error.HTTPError) and 400 <= error.code < 500
            if attempt == 3 or (failed_request and error.code not in (408, 429)):
                raise
            time.sleep(1 + attempt * 2)


def get_archive_scan(url):
    try:
        return get(url.replace(ARCHIVE, SCAN_ARCHIVE, 1))
    except (OSError, HTTPException):
        try:
            return get(url)
        except (OSError, HTTPException) as error:
            raise RuntimeError(f"Unable to read the archived scan at {url}") from error


def add_job(jobs, deck, sid, url, page, license_name, svg=False):
    jobs.append({"deck": deck, "sid": sid, "url": url, "source": page,
                 "license": license_name, "svg": svg})


def jobs_rws(jobs):
    # The archive holds Pamela Colman Smith's Pam-A scans. Its deck numbering
    # is Strength VIII and Justice XI, the same numbering as the bundled RWS.
    major_names = ("Fool", "Magician", "High_Priestess", "Empress", "Emperor", "Hierophant",
                   "Lovers", "Chariot", "Strength", "Hermit", "Wheel_of_Fortune", "Justice",
                   "Hanged_Man", "Death", "Temperance", "Devil", "Tower", "Star", "Moon",
                   "Sun", "Judgement", "World")
    major_sids = [sid for sid, _ in MAJORS]
    major_sids[8], major_sids[11] = major_sids[11], major_sids[8]
    cards = [(sid, f"ar{number:02}", f"{number:02}_{name}.jpg")
             for number, (sid, name) in enumerate(zip(major_sids, major_names, strict=True))]
    suits = {"wands": ("wa", "Wands"), "cups": ("cu", "Cups"),
             "swords": ("sw", "Swords"), "pentacles": ("pe", "Pents")}
    rank_codes = {1: "ac", 11: "pa", 12: "kn", 13: "qu", 14: "ki"}
    for suit, (code, directory_suit) in suits.items():
        for rank in range(1, 15):
            sid = f"{suit}_{COURTS.get(rank, f'{rank:02}')}"
            cards.append((sid, code + rank_codes.get(rank, f"{rank:02}"), f"{directory_suit}{rank:02}.jpg"))
    for sid, filename, source_name in cards:
        page = f"https://github.com/mixvlad/TarotCards/blob/{TAROT_CARDS}/tarot/rider-waite/full/{source_name}"
        add_job(jobs, "rws", sid, f"{ARCHIVE}/rider-waite/full/{source_name}", page, "Public domain")
        jobs[-1]["jpeg"] = filename


def jobs_wirth(jobs):
    base = ARCHIVE + "/oswald-wirth/"
    metadata = json.loads(get_archive_scan(base + "metadata.json"))
    cards = {int(entry["card"].split("_", 1)[0]): entry for entry in metadata["cards"]}
    for number, (sid, _) in enumerate(MAJORS):
        entry = cards[number]
        if entry.get("license") != "Public domain":
            raise ValueError(f"Unexpected license for {entry['card']}")
        add_job(jobs, "wirth", sid, base + "full/" + entry["card"], entry["source_url"], "Public domain")
        jobs[-1]["jpeg"] = sid


def jobs_egyptian(jobs):
    # Keep the project's existing Falconnier plate assignments for the Fool
    # and the World. Marselia uses M00 for its copy of Commons plate 22.
    plates = {sid: number for number, (sid, _) in enumerate(MAJORS)}
    plates.update(the_fool=21, the_world=22)
    base = "https://marselia.app/assets/decks/falconnier-egyptian"
    for sid, number in plates.items():
        title = urllib.parse.quote(f"Egyptian_Tarot_(Falconnier)_{number:02}.png")
        page = "https://commons.wikimedia.org/wiki/File:" + title
        add_job(jobs, "egyptian", sid, f"{base}/M{number % 22:02}.webp", page, "CC0-1.0")
        jobs[-1]["jpeg"] = sid


def jobs_marseille(jobs):
    base = f"https://raw.githubusercontent.com/SONDLecT/woodcut-tarot/{WOODCUT}/colori/"
    pairs = list(MAJORS)
    for suit, source_suit in SUITS.items():
        for rank in range(1, 15):
            key = COURTS.get(rank, f"{rank:02}")
            sid = f"{suit}_{key}"
            source_rank = COURTS.get(rank, "ace" if rank == 1 else f"{rank:02}")
            pairs.append((sid, f"{source_suit}-{source_rank}"))
    for sid, name in pairs:
        page = f"https://github.com/SONDLecT/woodcut-tarot/blob/{WOODCUT}/colori/{name}.svg"
        add_job(jobs, "marseille-noblet", sid, base + name + ".svg", page, "CC0-1.0", True)


def jobs_visconti(jobs):
    base = ARCHIVE + "/visconti-sforza/"
    metadata = json.loads(get(base + "metadata.json"))
    by_card = {entry["card"]: entry for entry in metadata["cards"]}
    major_names = ["Fool", "Magician", "High_Priestess", "Empress", "Emperor", "Hierophant",
                   "Lovers", "Chariot", "Justice", "Hermit", "Wheel_of_Fortune", "Strength",
                   "Hanged_Man", "Death", "Temperance", "Devil", "Tower", "Star", "Moon",
                   "Sun", "Judgement", "World"]
    major_sids = [sid for sid, _ in MAJORS]
    pairs = [(sid, f"{i:02}_{major_names[i]}.jpg") for i, sid in enumerate(major_sids)]
    source_suits = {"wands": "Wands", "cups": "Cups", "swords": "Swords", "pentacles": "Pents"}
    for suit, source in source_suits.items():
        for rank in range(1, 15):
            sid = f"{suit}_{COURTS.get(rank, f'{rank:02}')}"
            pairs.append((sid, f"{source}{rank:02}.jpg"))
    for sid, filename in pairs:
        entry = by_card.get(filename)
        if entry is None:
            continue
        if entry.get("license") != "Public domain":
            raise ValueError(f"Unexpected license for {filename}")
        add_job(jobs, "visconti", sid, base + "full/" + filename,
                entry["source_url"], "Public domain")


def jobs_minchiate(jobs):
    prefix = "Minchiate card deck - Florence - 1860-1890 - "
    # Only named, unambiguous matches; Minchiate's opening trumps do not all
    # correspond to the modern shared 78-card model.
    trump_names = {
        "the_fool": "Il Matto -", "temperance": "06 - La Temperanza", "strength": "07 - La Forza",
        "justice": "08 - La Giustizia", "wheel_of_fortune": "09 - La Ruota della Fortuna",
        "the_chariot": "10 - Il Carro", "hanged_man": "12 - L'Impiccato", "death": "13 - La Morte",
        "the_devil": "14 - Il Diavolo", "the_tower": "15 - La Casa del Diavolo",
        "the_star": "36 - La Stella", "the_moon": "37 - La Luna", "the_sun": "38 - Il Sole",
        "the_world": "39 - Il Mondo", "judgement": "40 - Le Trombe",
        "minchiate_virtue_0": "18 - La Fede", "minchiate_virtue_1": "16 - La Speranza",
        "minchiate_virtue_2": "19 - La Carità", "minchiate_virtue_3": "17 - La Prudenza",
        "minchiate_elem_0": "20 - Il Fuoco", "minchiate_elem_1": "21 - L'Acqua",
        "minchiate_elem_2": "23 - L'Aria", "minchiate_elem_3": "22 - La Terra",
        "minchiate_zod_0": "27 - L'Ariete", "minchiate_zod_1": "34 - Il Toro",
        "minchiate_zod_2": "35 - I Gemelli", "minchiate_zod_3": "30 - Il Cancro",
        "minchiate_zod_4": "33 - Il Leone", "minchiate_zod_5": "25 - La Vergine",
        "minchiate_zod_6": "24 - La Bilancia", "minchiate_zod_7": "26 - Il Scorpione",
        "minchiate_zod_8": "29 - Il Sagittario", "minchiate_zod_9": "28 - Il Capricorno",
        "minchiate_zod_10": "32 - L'Acquario", "minchiate_zod_11": "31 - I Pesci",
    }
    pairs = [(sid, prefix + "Trumps - " + name + ".jpg") for sid, name in trump_names.items()]
    for suit, name in {"wands": "Batons", "cups": "Cups", "swords": "Swords", "pentacles": "Coins"}.items():
        for rank in range(1, 15):
            sid = f"{suit}_{COURTS.get(rank, f'{rank:02}')}"
            tail = {11: " - Jack", 12: " - Knight", 13: " - Queen", 14: " - King"}.get(rank, "")
            pairs.append((sid, f"{prefix}{name} - {rank:02}{tail}.jpg"))
    # API supplies original file URLs plus a 420px thumbnail and its per-file license.
    for start in range(0, len(pairs), 40):
        batch = pairs[start:start + 40]
        query = urllib.parse.urlencode({"action": "query", "format": "json", "prop": "imageinfo",
            "iiprop": "url|extmetadata", "iiurlwidth": 420,
            "titles": "|".join("File:" + title for _, title in batch)})
        response = json.loads(get("https://commons.wikimedia.org/w/api.php?" + query))
        pages = {page["title"].removeprefix("File:").replace("_", " "): page
                 for page in response["query"]["pages"].values()}
        for sid, title in batch:
            info = pages[title]["imageinfo"][0]
            license_name = info.get("extmetadata", {}).get("LicenseShortName", {}).get("value", "")
            if not re.search(r"public domain|pdm", license_name, re.I):
                raise ValueError(f"Unexpected license {license_name!r} for {title}")
            add_job(jobs, "minchiate", sid, info.get("thumburl", info["url"]),
                    "https://commons.wikimedia.org/wiki/File:" + urllib.parse.quote(title.replace(" ", "_")),
                    license_name)


def jobs_lenormand(jobs):
    # BnF's Dondorf album contains cards 1–31 and 33–36, each followed by its
    # reverse. Card 32 is cropped from a scan of the British Museum copy.
    prefix = "Jeu de cartomancie - jeu de cartes, estampe - btv1b105431980"
    pairs = []
    for number in range(1, 37):
        if number == 32:
            title = "Print, playing-card (BM 1896,0501.308 1).jpg"
        else:
            scan = 2 * (number if number < 32 else number - 1) - 1
            title = f"{prefix} ({scan:02} of 70).jpg"
        pairs.append((number, title))
    query = urllib.parse.urlencode({"action": "query", "format": "json", "prop": "imageinfo",
        "iiprop": "url|extmetadata", "iiurlwidth": 420,
        "titles": "|".join("File:" + title for _, title in pairs)})
    response = json.loads(get("https://commons.wikimedia.org/w/api.php?" + query))
    pages = {page["title"].removeprefix("File:").replace("_", " "): page
             for page in response["query"]["pages"].values()}
    for number, title in pairs:
        info = pages[title]["imageinfo"][0]
        license_name = info.get("extmetadata", {}).get("LicenseShortName", {}).get("value", "")
        if not re.search(r"public domain|pdm", license_name, re.I):
            raise ValueError(f"Unexpected license {license_name!r} for {title}")
        # Use the full 1250x1600 scan for the museum crop, not a thumbnail.
        url = info["url"] if number == 32 else info.get("thumburl", info["url"])
        add_job(jobs, "lenormand-dondorf", f"lenormand_{number:02}", url,
                "https://commons.wikimedia.org/wiki/File:" + urllib.parse.quote(title.replace(" ", "_")),
                license_name)
        if number == 32:
            jobs[-1]["crop"] = (752, 35, 993, 423)


def jobs_playing_cards(jobs):
    base = f"https://raw.githubusercontent.com/rnvannatta/playing-cards/{PLAYING_CARDS}/png/"
    for suit in ("hearts", "clubs", "diamonds", "spades"):
        for rank in range(1, 14):
            name = {1: "ace", 11: "jack", 12: "queen", 13: "king"}.get(rank, str(rank))
            filename = f"{name}_of_{suit}.png"
            sid = f"card_{suit}_{rank:02}"
            page = f"https://github.com/rnvannatta/playing-cards/blob/{PLAYING_CARDS}/png/{filename}"
            add_job(jobs, "cartomancy", sid, base + filename, page, "CC0-1.0")


def produce(job, refresh=False):
    jpeg = job.get("jpeg")
    output = ROOT / job["deck"] / (jpeg + ".jpg" if jpeg else job["sid"] + ".webp")
    encoded = None
    if refresh or not output.exists():
        url = job["url"]
        raw = get_archive_scan(url) if jpeg and url.startswith(ARCHIVE + "/") else get(url)
        if job["svg"]:
            result = subprocess.run(["rsvg-convert", "--width", "420", "--format", "png"],
                                    input=raw, capture_output=True, check=True)
            raw = result.stdout
        with Image.open(BytesIO(raw)) as source:
            image = source.convert("RGBA")
        if job.get("crop"):
            image = image.crop(job["crop"])
        # Flatten transparent edges onto paper white rather than black.
        paper = Image.new("RGB", image.size, "white")
        paper.paste(image, mask=image.getchannel("A"))
        image = paper
        image.thumbnail((640, 1000) if jpeg else (420, 860), Image.Resampling.LANCZOS)
        buffer = BytesIO()
        if jpeg:
            image.save(buffer, "JPEG", quality=85, optimize=True, progressive=True)
        else:
            image.save(buffer, "WEBP", quality=85, method=5)
        encoded = buffer.getvalue()
    data = encoded if encoded is not None else output.read_bytes()
    record = {"deck": job["deck"], "sid": job["sid"], "source": job["source"],
              "license": job["license"], "sha256": sha256(data).hexdigest()}
    with Image.open(BytesIO(data)) as image:
        if jpeg:
            if image.format != "JPEG" or image.height < JPEG_MIN_HEIGHT[job["deck"]]:
                raise ValueError(f"Expected a high-resolution JPEG for {output.name}; use --refresh-scans")
            record.update(file="tarot-art/" + output.relative_to(ROOT).as_posix(), width=image.width, height=image.height)
        image.verify()
    return output, encoded, record


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--refresh-scans", nargs="?", const="all", choices=["all", *JPEG_MIN_HEIGHT],
                        help="Regenerate the high-resolution JPEGs for all decks or one selected deck")
    selected = parser.parse_args().refresh_scans
    refresh = selected is not None
    refreshed_decks = {selected} if selected and selected != "all" else set(JPEG_MIN_HEIGHT)
    manifest = ROOT / "historical-sources.json"
    previous = json.loads(manifest.read_text(encoding="utf-8")) if refresh else []
    jobs = []
    for deck, import_scans in {"rws": jobs_rws, "wirth": jobs_wirth, "egyptian": jobs_egyptian}.items():
        if deck in refreshed_decks:
            import_scans(jobs)
    if not refresh:
        jobs_marseille(jobs)
        jobs_visconti(jobs)
        jobs_minchiate(jobs)
        jobs_lenormand(jobs)
        jobs_playing_cards(jobs)
    results = []
    with ThreadPoolExecutor(max_workers=6) as pool:
        futures = [pool.submit(produce, job, refresh) for job in jobs]
        for future in as_completed(futures):
            results.append(future.result())
            if len(results) % 20 == 0:
                print(f"Processed {len(results)}/{len(jobs)}", flush=True)
    # Validate the entire download batch before replacing any bundled faces.
    records = [record for record in previous if record["deck"] not in refreshed_decks]
    for output, encoded, record in results:
        if encoded is not None:
            output.parent.mkdir(parents=True, exist_ok=True)
            output.write_bytes(encoded)
        records.append(record)
    records.sort(key=lambda item: (item["deck"], item["sid"]))
    manifest.write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"Done: {len(results)} images", flush=True)


if __name__ == "__main__":
    main()

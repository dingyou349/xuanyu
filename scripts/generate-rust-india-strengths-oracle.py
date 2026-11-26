"""Record original Jyotish strengths and pure helpers without source writes.

Expected values come exclusively from the actual original modules. The native
engine never loads this file or executes Python; this is independent test data.
"""
import argparse
import copy
import hashlib
import itertools
import json
import math
from pathlib import Path
import random
import sys
sys.dont_write_bytecode = True


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference-root", type=Path, required=True)
    parser.add_argument("--ephe-path", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    reference, output = args.reference_root.resolve(), args.output.resolve()
    if output.is_relative_to(reference):
        raise SystemExit("Output must be outside the read-only reference")
    sys.path.insert(0, str(reference / "flatlib-ctrad2"))
    sys.path.insert(0, str(reference / "astropy"))
    import jsonpickle
    import swisseph as swiss
    from flatlib import const
    from flatlib.datetime import Datetime
    from flatlib.ephem import eph, swe
    from astrostudy.india import jyotish_engine as source
    from astrostudy.india import shadbala_bphs as sb
    from astrostudy.india import bhava_bala as bb
    from astrostudy.india import avastha as av
    from astrostudy.india.india_chart_kernel import IndiaChartKernel, INDIA_AYANAMSA_MODES
    from astrostudy.india.varga import apply_varga_chart, VARGA_VARIANT_CHOICES
    try:
        from astrostudy.india.varga import get_supported_vargas
    except ImportError:
        from astrostudy.india.varga import VARGA_DEFINITIONS
        def get_supported_vargas():
            return [dict(row, chartnum=number) for number, row in VARGA_DEFINITIONS.items()]
    if swiss.version != "2.10.03":
        raise SystemExit(f"Expected Swiss 2.10.03, got {swiss.version}")
    swe.setPath(str(args.ephe_path.resolve()))
    randomizer = random.Random(202610114)
    cases, pure_cases = [], []

    def encode(value):
        return json.loads(jsonpickle.encode(value, unpicklable=False, make_refs=False))

    functions = {name: getattr(sb, name) for name in (
        "naisargika_bala", "uchcha_bala", "saptavargaja_bala", "saptavargaja_dignity_map",
        "vimsopaka_bala", "ojayugma_bala", "kendradi_bala", "drekkana_bala", "sthana_bala",
        "dig_bala", "dig_weak_point", "dig_bala_continuous", "nathonnatha_bala", "paksha_bala", "tribhaga_bala", "hora_lord_at",
        "vara_bala", "hora_bala", "abda_masa_bala", "ayana_bala", "kala_bala",
        "cheshta_bala", "sphuta_drishti", "drik_bala", "compute_shadbala",
        "ishta_kashta_phala", "compute_all")}
    functions.update({name: getattr(av, name) for name in (
        "jagradadi_avastha", "deeptadi_avastha", "lajjitadi_avastha", "sayanadi_avastha",
        "naisargika_karaka", "naisargika_karaka_table", "sthira_karaka")})
    functions.update({name: getattr(bb, name) for name in ("bhava_dig_bala_for_sign", "bhava_bala")})

    def pure(name, *values, **kwargs):
        record = {"name": name, "args": values, "kwargs": kwargs}
        try:
            record["expected"] = encode(functions[name](*values, **kwargs))
        except Exception as error:
            record["expectedError"] = type(error).__name__
        pure_cases.append(record)

    def adjacent(center):
        return [math.nextafter(center, -math.inf), center, math.nextafter(center, math.inf)]

    planets = sb.SHADBALA_PLANETS
    planet_probes = planets + [const.NORTH_NODE, const.SOUTH_NODE, "unknown"]
    lons = [-720.0, -360.0, -1e-14, 0.0, 360.0, 720.0]
    for sign in range(13):
        for band in range(10):
            lons.extend(adjacent(30.0 * sign + band * (30.0 / 9.0)))
    lons.extend(randomizer.uniform(-720, 1080) for _ in range(24))
    for planet in planet_probes:
        pure("naisargika_bala", planet)
        for lon in lons:
            pure("uchcha_bala", planet, lon)
            pure("ojayugma_bala", planet, lon)
        for lon in [a for center in [0, 10, 20, 30] for a in adjacent(float(center))]:
            pure("drekkana_bala", planet, lon)
        for house in range(-12, 25):
            pure("dig_bala", planet, house)
        for fraction in [a for center in [-1, 0, 0.25, 0.5, 0.75, 1, 2] for a in adjacent(float(center))]:
            pure("nathonnatha_bala", planet, fraction)
        for angle in [a for center in range(0, 361, 30) for a in adjacent(float(center))]:
            pure("sphuta_drishti", planet, angle)
        for decl in [None, -48, -24, -1e-10, 0, 1e-10, 24, 48]:
            pure("ayana_bala", planet, decl)
        for moon in [a for center in [0, 90, 180, 270, 360] for a in adjacent(float(center))]:
            for double in (False, True):
                pure("paksha_bala", planet, 0.0, moon, double)
        for day, segment in itertools.product((False, True), range(-1, 4)):
            pure("tribhaga_bala", planet, day, segment)
        for retro, stationary, previous in itertools.product((False, True), repeat=3):
            for speed in [None] + [a for center in [0, 0.5, 0.85, 1, 1.5] for a in adjacent(float(center))]:
                pure("cheshta_bala", planet, retro, stationary, speed, 1.0, previous)
        for lord in [None] + planet_probes:
            pure("vara_bala", planet, lord)
            pure("hora_bala", planet, lord)
        for year, month in [(None, None), (None, planet), (planet, None), (planet, planet), ("unknown", "unknown")]:
            pure("abda_masa_bala", planet, year, month)
    for house in range(-12, 25):
        pure("kendradi_bala", house)
        pure("naisargika_karaka", house)
    for weekday in range(-8, 15):
        for hour in range(-1, 26):
            pure("hora_lord_at", weekday, hour)
    for value in (None, {}, {"1":"moolatrikona"}, {"1":"own_sign", "2":"adhimitra", "3":"friend", "7":"neutral", "9":"enemy", "12":"adhisatru", "30":"unknown"}):
        pure("saptavargaja_bala", value)

    # D1 degree and Varga seam probes across every planet and every legal
    # variant, imported from the actual original variant registry.
    signs = {p: const.LIST_SIGNS[(2*i+1)%12] for i,p in enumerate(planets)}
    variant_maps = [None] + [{chart: variant} for chart, variants in VARGA_VARIANT_CHOICES.items() for variant in variants]
    for planet in planets:
        mt = sb._MOOLATRIKONA[planet]
        index = const.LIST_SIGNS.index(mt[0])
        for lon in [a for degree in [0, mt[1], mt[2], 30] for a in adjacent(index*30.0 + degree)]:
            for variants in variant_maps:
                pure("saptavargaja_dignity_map", planet, lon, signs, None, variants)
                pure("vimsopaka_bala", planet, lon, signs, None, variants)
        pure("saptavargaja_dignity_map", planet, index*30+25.0, signs, 10.0)
        pure("vimsopaka_bala", planet, index*30+25.0, signs, 10.0)
    for planet in planet_probes:
        for context in [
            {}, {"lon":133.25}, {"lon":133.25,"signlon":3.25,"houseFromLagna":7},
            {"lon":133.25,"d1Lon":150.01,"planetSigns":signs},
            {"lon":133.25,"d1Lon":150.01,"d1Signlon":18.0,"planetSigns":signs,"declination":-18.123},
            {"lon":133.25,"perVargaDignity":{"1":"own_sign","2":"friend"},"weekdayLord":"Sun","horaLord":"Moon","yearLord":"Mars","monthLord":"Venus","declination":23.44,"aspecting":[["Sun",0.0],["Mars",90.0],["Jupiter",270.0]]},
        ]:
            pure("compute_shadbala", planet, context)
    pure("compute_all", {})
    pure("compute_all", {p:{"lon":33.5*i,"d1Lon":10+30*i,"planetSigns":signs,"sunLon":15.0,"moonLon":240.0,"declination":0.0,"yearLord":"Sun","monthLord":"Moon","weekdayLord":"Mars","horaLord":"Venus"} for i,p in enumerate(planets)})
    war_contexts = {p:{"lon":33.5*i,"angles":{"asc":17.0,"mc":294.0},"d1Lon":10+30*i,"planetSigns":signs,"sunLon":15.0,"moonLon":240.0,"declination":0.0,"yearLord":"Sun","monthLord":"Moon","weekdayLord":"Mars","horaLord":"Venus"} for i,p in enumerate(planets)}
    pure("compute_all", war_contexts, yuddha_pairs=[{"winner":"Venus","loser":"Mars"},{"winner":"Mars","loser":"Mercury"},{"winner":"unknown","loser":"Saturn"}])
    for planet, lon, angles in itertools.product(planet_probes, [0.0,17.0,179.9,360.0,-20.0], [None,{}, {"asc":17.0,"mc":294.0}]):
        pure("dig_weak_point", planet, angles)
        pure("dig_bala_continuous", planet, lon, angles)
    for dignity, compound, combust in itertools.product(["debilitation","neutral","own_sign"], [None,"adhimitra","satru"], [False,True]):
        pure("deeptadi_avastha", dignity, compound=compound, combust=combust, in_malefic_sign=True, khala_rule="debilitation")
    for target in [None, 0.0, 180.0]:
        for aspecting in [None, [], [["Sun",1.0],["Moon",2.0]], [[p, 30.5*i] for i,p in enumerate(planet_probes)]]:
            pure("drik_bala", aspecting, target)
    for uc, ch, pending in itertools.product([-1, 0, 30, 60, 61], [-1, 0, 15, 30, 60, 120], (False, True)):
        pure("ishta_kashta_phala", uc, ch, pending)
    for sign in const.LIST_SIGNS + [None, "unknown"]:
        for house in [None, "bad", -12, 1, 4, 7, 10, 12, 25]:
            pure("bhava_dig_bala_for_sign", sign, house)
    for dignity in ["deep_exaltation","exaltation","moolatrikona","own_sign","neutral","debilitation","unknown",None]:
        for relation in [None,"friend","neutral","enemy","unknown"]:
            pure("jagradadi_avastha", dignity, relation)
            for compound in [None,"adhimitra","mitra","sama","satru","adhisatru"]:
                for combust, conjunct, malefic in itertools.product((False, True), repeat=3):
                    pure("deeptadi_avastha", dignity, relation, combust=combust, conjunct_malefic=conjunct, in_malefic_sign=malefic, compound=compound)
        for house, sign, conjuncts in itertools.product([1,5], ["Aries","Cancer"], [[],["Sun"],["Moon"],["Jupiter"],["Saturn","Venus"]]):
            for aspect, combust in itertools.product((False, True), repeat=2):
                pure("lajjitadi_avastha", house,dignity,sign,conjuncts,aspect,combust)
    for nak, planet, nav in itertools.product(range(1,28),source.JYOTISH_PLANETS,range(1,10)):
        pure("sayanadi_avastha",nak,planet,nav,1+(nak*3)%27,1+(nav*7)%60,1+(nak*5)%12)
    for alias in ["Rahu","Ketu","unknown",None]:
        pure("sayanadi_avastha",1,alias,1,1,1,1)
    for index in range(6):
        values = [1,"Sun",1,1,1,1]
        values[index] = None
        pure("sayanadi_avastha",*values)
    pure("naisargika_karaka_table")
    pure("sthira_karaka")
    # Pure Bhava Bala also covers its legitimate direct supplied-cusp API;
    # JyotishEngine wrapper must remain the source's whole-sign-mid mode.
    shadbala = {p:{"totalVirupa":300+10*i} for i,p in enumerate(planets)}
    lons_map = {p:45.5*i for i,p in enumerate(planets)}
    pure("bhava_bala")
    for lagna in const.LIST_SIGNS:
        pure("bhava_bala", lagna_sign=lagna,planet_shadbala=shadbala,planet_lons=lons_map,planet_signs=signs)
        pure("bhava_bala", lagna_sign=lagna,planet_shadbala=shadbala,planet_lons=lons_map,planet_signs=signs,house_cusps={h:30*h+1.234 for h in range(1,13)})
    for kwargs in [
        {"house_lords":{1:"Mars",2:"Sun",3:"unknown"}},
        {"house_lords":{1:"Mars",2:"Sun"},"planet_shadbala":shadbala,"planet_lons":lons_map,"house_cusps":{1:15.0}},
        {"lagna_sign":"Aries","planet_shadbala":{},"planet_lons":{}},
        {"lagna_sign":"Aries","planet_shadbala":shadbala,"house_occupancy":{1:["Sun","Moon","unknown"],2:["Mars"]}},
    ]:
        pure("bhava_bala", **kwargs)

    base = {"date":"1987/09/04","time":"23:48:51","zone":"+05:30","ad":1,
            "lat":19.0760,"lon":72.8777,"indiaAyanamsa":"lahiri","indiaHsys":0,"nodeType":"mean"}

    def compact(kernel, params):
        response = encode(kernel.to_response(params))
        response["chart"] = {key:response["chart"][key] for key in ("objects","date","geo","isDiurnal")}
        return {"params":response["params"],"chart":response["chart"]}

    def record(case_id, params=None, chartnum=1, variant=None, mutate=None):
        data = dict(base, **(params or {}))
        display = IndiaChartKernel(data)
        d1 = copy.deepcopy(display) if chartnum!=1 else display
        if chartnum!=1:
            apply_varga_chart(display,chartnum,variant)
        if mutate:
            mutate(display,d1)
        engine = source.JyotishEngine(display,chartnum=chartnum,d1_perchart=d1 if chartnum!=1 else None,
                                     varga_variants=data.get("vargaVariant"),karaka_scheme=data.get("karakaScheme"),
                                     yuddha_criterion=data.get("yuddhaCriterion"),dasha_variants=data.get("dashaVariants"))
        entry = {"id":case_id,"params":data,"display":compact(display,data),"d1":compact(d1,data),"nativeKernel":mutate is None}
        try:
            results = {"shadbalaBphs":engine.shadbala_bphs(),
                       "strengths":engine.strengths(),"bhavaBala":engine.bhava_bala()}
            if hasattr(engine, "shadbala"):
                results["shadbala"] = engine.shadbala()
            entry["expected"] = encode(results)
            entry["timeContext"] = encode(engine._shadbala_time_context(engine._is_day_birth()))
            entry["sayanadiGhati"] = engine._sayanadi_ghati()
        except Exception as error:
            entry["expectedError"] = type(error).__name__
        cases.append(entry)

    for ayanamsa in INDIA_AYANAMSA_MODES:
        record("ayanamsa-"+ayanamsa,{"indiaAyanamsa":ayanamsa})
    record("deeptadi-khala-debilitation", {"dashaVariants":{"deeptadiKhala":"debilitation"}})
    for house in [0]+list(range(2,25)):
        record(f"houses-{house}",{"indiaHsys":house,"nodeType":"true" if house%2 else "mean"})
    for row in get_supported_vargas():
        if row["chartnum"]!=1:
            record(f"varga-{row['chartnum']}",chartnum=row["chartnum"])
    for chartnum,variants in VARGA_VARIANT_CHOICES.items():
        for variant in variants:
            record(f"varga-{chartnum}-{variant}",{"vargaVariant":{str(chartnum):variant}},chartnum,variant)
    for name, params in [
        ("utc0",{"date":"2001/01/01","time":"00:00:00","zone":0,"lat":51.4779,"lon":0}),
        ("midnight-west",{"date":"1973/08/02","time":"00:05:19","zone":"-08:00","lat":37.77,"lon":-122.41}),
        ("southern",{"date":"2023/02/17","time":"13:17:43","zone":"+11:00","lat":-33.8688,"lon":151.2093}),
        ("bce",{"date":"0500/03/21","time":"14:11:31","zone":"+02:00","lat":30.04,"lon":31.24,"ad":-1}),
        ("julian-last",{"date":"1582/10/04","time":"23:59:57","zone":"+01:00","lat":41.9,"lon":12.5}),
        ("gregorian-first",{"date":"1582/10/15","time":"00:00:02","zone":"+01:00","lat":41.9,"lon":12.5}),
        ("polar-summer",{"date":"2024/06/21","time":"12:34:56","zone":"+02:00","lat":78.2232,"lon":15.6469,"indiaHsys":3}),
        ("polar-winter",{"date":"2024/12/21","time":"01:11:29","zone":"+01:00","lat":78.2232,"lon":15.6469,"indiaHsys":4}),
        ("extreme-future",{"date":"4700/05/15","time":"11:16:31","zone":"+09:00","lat":35.7,"lon":139.7}),
        ("historical-unpadded",{"date":"42/1/2","time":"4:5","zone":0,"lat":31.2,"lon":29.9}),
    ]:
        record(name,params)
    for weekday in range(7):
        for hour in [0,5,6,12,18,23]:
            record(f"week-{weekday}-hour-{hour}",{"date":f"2024/09/{1+weekday:02d}","time":f"{hour:02d}:07:31"})
    for index in range(24):
        record(f"random-{index}",{"date":f"{randomizer.randint(1800,2100)}/{randomizer.randint(1,12):02d}/{randomizer.randint(1,28):02d}",
               "time":f"{randomizer.randrange(24):02d}:{randomizer.randrange(60):02d}:{randomizer.randrange(60):02d}",
               "zone":randomizer.choice(["-08:00","+01:00","+05:30","+08:00","+09:30"]),"lat":randomizer.uniform(-60,60),"lon":randomizer.uniform(-175,175),
               "indiaAyanamsa":randomizer.choice(["lahiri","raman","krishnamurti","fagan_bradley","true_citra"]),"nodeType":randomizer.choice(["mean","true"])})
    for event in ["sunrise","sunset","day-third1","day-third2","night-third1","night-third2","hora12","ghati1","ghati60"]:
        for delta in [-1e-8,-1e-10,0.0,1e-10,1e-8]:
            def mutate(display,d1,event=event,delta=delta):
                jd,lat,lon = d1.dateTime.jd,d1.pos.lat,d1.pos.lon
                sr=eph.lastSunrise(jd,lat,lon)
                ss=eph.nextSunset(sr,lat,lon)
                ns=eph.nextSunrise(ss,lat,lon)
                centers={"sunrise":sr,"sunset":ss,"day-third1":sr+(ss-sr)/3,"day-third2":sr+2*(ss-sr)/3,
                         "night-third1":ss+(ns-ss)/3,"night-third2":ss+2*(ns-ss)/3,"hora12":ss,
                         "ghati1":sr+24/1440,"ghati60":sr+60*24/1440}
                for kernel in [display]+([d1] if d1 is not display else []):
                    value=centers[event]+delta
                    kernel.dateTime=Datetime.fromJD(value,kernel.zone)
                    kernel.chart.date=kernel.dateTime
                    kernel.chart.orgdate=kernel.dateTime
                    kernel.isDiurnal=sr<=value<ss
            record(f"time-{event}-{delta}",mutate=mutate)
    for planet in source.JYOTISH_PLANETS:
        exalt=source.EXALTATION.get(planet)
        mt=source.MOOLATRIKONA.get(planet)
        probes=set([0.0,6.0,12.0,18.0,24.0,30.0,360.0])
        if exalt:
            center=30*const.LIST_SIGNS.index(exalt[0])+exalt[1]
            probes.update([center-1,center,center+1,center+180])
        if mt:
            probes.update([30*const.LIST_SIGNS.index(mt[0])+mt[1],30*const.LIST_SIGNS.index(mt[0])+mt[2]])
        for center in sorted(probes):
            for longitude in adjacent(center):
                def mutate(display,d1,planet=planet,longitude=longitude):
                    obj=display.chart.get(planet)
                    obj.relocate(longitude % 360.0)
                    obj.house="House5" if int(longitude)%2 else "House1"
                record(f"degree-{planet}-{longitude!r}",mutate=mutate)
    for planet in planets:
        for motion in ["Direct","Retrograde","Stationary",None]:
            for ratio in [0.49,0.5,0.849999,0.85,0.999999,1.0,1.499999,1.5]:
                def mutate(display,d1,planet=planet,motion=motion,ratio=ratio):
                    obj=display.chart.get(planet)
                    obj.movedir=motion
                    obj.lonspeed=obj.meanMotion()*ratio*(-1 if motion=="Retrograde" else 1)
                record(f"motion-{planet}-{motion}-{ratio}",mutate=mutate)
    for missing in source.JYOTISH_PLANETS+[const.ASC]:
        def mutate(display,d1,missing=missing):
            display.chart.objects.content={k:v for k,v in display.chart.objects.content.items() if k!=missing}
            display.chart.angles.content={k:v for k,v in display.chart.angles.content.items() if k!=missing}
        record("missing-"+missing,mutate=mutate)
    source_files=["astropy/astrostudy/india/"+name for name in ["jyotish_engine.py","shadbala_bphs.py","avastha.py","bhava_bala.py","primitives.py","varga.py","nakshatra_data.py","india_chart_kernel.py"]]
    source_files += ["astropy/astrostudy/nakshatra.py","flatlib-ctrad2/flatlib/ephem/swe.py","flatlib-ctrad2/flatlib/ephem/eph.py","flatlib-ctrad2/flatlib/datetime.py","flatlib-ctrad2/flatlib/object.py","flatlib-ctrad2/flatlib/props.py"]
    source_files += [str(path.relative_to(reference)).replace("\\", "/")
                     for path in sorted((reference / "astropy/astrostudy/india/jyotish_parts").glob("*.py"))]
    result={"generator":Path(__file__).name,"pythonVersion":sys.version.split()[0],"swissephVersion":swiss.version,
            "provenance":"Actual original JyotishEngine four strength methods and original pure helpers; independent real charts and explicit boundary copies; never loaded by production.",
            "sources":[{"file":name,"sha256":hashlib.sha256((reference/name).read_bytes()).hexdigest()} for name in source_files],
            "cases":cases,"pureCases":pure_cases}
    output.parent.mkdir(parents=True,exist_ok=True)
    output.write_bytes((json.dumps(result,ensure_ascii=False,separators=(",",":"),allow_nan=False)+"\n").encode("utf-8"))
    print(f"Recorded {len(cases)} original analyses ({sum(c['nativeKernel'] for c in cases)} native, {sum('expectedError' in c for c in cases)} exceptions), {len(pure_cases)} pure helpers; {output.stat().st_size} bytes")


if __name__ == "__main__":
    main()

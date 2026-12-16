"""Project signed formula HTTP cases and recheck the standalone reference evaluator."""
import argparse
import base64
from contextlib import contextmanager
import gzip
import hashlib
import json
import math
import re
import os
from pathlib import Path, PureWindowsPath
import subprocess
import tempfile


ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "rust/xuanyu-contract/test-data"
CATALOGUES = ROOT / "rust/xuanyu-contract/src/data/reference-catalogues"
MATRIX = DATA / "formula-calculation-oracle.json"
OPERATOR_CASES = DATA / "formula-operators-oracle.json"
NUMBER_CASES = DATA / "formula-number-theory-oracle.json"
SPECIAL_CASES = DATA / "formula-special-function-oracle.json"
RANDOM_CASES = DATA / "formula-random-oracle.json"
COEFFICIENTS = CATALOGUES / "mxparser-4.4.2-error-function-coefficients.json"
ELEMENTARY_VALUES = CATALOGUES / "mxparser-4.4.2-elementary-values.json"
SPECIAL_COEFFICIENTS = CATALOGUES / "mxparser-4.4.2-special-function-coefficients.json"
HTTP_CASES = DATA / "formula-calculate-final.json"
ARTIFACTS = (
    "horosa-classes.jar",
    "lib/boundless-1.2.1.2.jar",
    "lib/MathParser.org-mXparser-4.4.2.jar",
    "lib/pinyin4j-2.5.1.jar",
)
JAVA_SOURCE = """
import boundless.utility.FormulaUtility;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.StringJoiner;
import org.mariuszgromada.math.mxparser.mathcollection.SpecialValue;
import org.mariuszgromada.math.mxparser.mathcollection.SpecialValueTrigonometric;

class FormulaOracle {
    public static void main(String[] args) throws Exception {
        if (args.length == 1 && args[0].equals("--special-functions")) {
            var type = Class.forName("org.mariuszgromada.math.mxparser.mathcollection.Coefficients");
            for (var name : new String[] {"EI", "lanchosGamma", "logGammaA", "logGammaB", "logGammaC"}) {
                var field = type.getDeclaredField(name);
                field.setAccessible(true);
                row(name, (double[]) field.get(null));
            }
            return;
        }
        if (args.length == 1 && args[0].equals("--elementary-values")) {
            for (var value : SpecialValueTrigonometric.valuesListTrig) {
                row("direct", value.xradFrom, value.xradTo, value.sin, value.cos,
                    value.tan, value.ctan, value.sec, value.csc);
            }
            inverse("asin", SpecialValueTrigonometric.valuesListAsin);
            inverse("acos", SpecialValueTrigonometric.valuesListAcos);
            inverse("atan", SpecialValueTrigonometric.valuesListAtan);
            inverse("acot", SpecialValueTrigonometric.valuesListActan);
            inverse("asec", SpecialValueTrigonometric.valuesListAsec);
            inverse("acsc", SpecialValueTrigonometric.valuesListAcsc);
            var type = Class.forName("org.mariuszgromada.math.mxparser.mathcollection.Coefficients");
            var field = type.getDeclaredField("lambertWqNearZero");
            field.setAccessible(true);
            row("lambert", (double[]) field.get(null));
            return;
        }
        if (args.length == 1 && args[0].equals("--coefficients")) {
            var type = Class.forName("org.mariuszgromada.math.mxparser.mathcollection.Coefficients");
            for (var field : type.getDeclaredFields()) {
                if (!field.getName().matches("(erfImp[A-N]|ervInvImp[A-G])[nd]")) {
                    continue;
                }
                field.setAccessible(true);
                var values = new StringJoiner(",");
                for (var value : (double[]) field.get(null)) {
                    values.add(Double.toString(value));
                }
                System.out.println(field.getName() + " " + values);
            }
            return;
        }
        var decoder = Base64.getDecoder();
        var input = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
        for (String line; (line = input.readLine()) != null;) {
            var fields = line.split(" ", -1);
            var expression = new String(decoder.decode(fields[0]), StandardCharsets.UTF_8);
            var vars = new String(decoder.decode(fields[1]), StandardCharsets.UTF_8);
            try {
                var arguments = FormulaUtility.getArgs(vars);
                System.out.println(Double.toString(FormulaUtility.calculate(expression, arguments)));
            } catch (RuntimeException error) {
                System.out.println("error:" + error.getMessage());
            }
        }
    }

    private static void inverse(String name, Iterable<SpecialValue> values) {
        for (var value : values) {
            row(name, value.xFrom, value.xTo, value.fv);
        }
    }

    private static void row(String name, double... values) {
        var row = new StringJoiner(",", name + " ", "");
        for (var value : values) {
            row.add(Double.toString(value));
        }
        System.out.println(row);
    }
}
"""


def sha(data):
    return hashlib.sha256(data).hexdigest()


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def encoded(text):
    return base64.b64encode(text.encode("utf-8")).decode("ascii")


def project_signed_capture(recording, expected_sha):
    raw = recording.read_bytes()
    if sha(raw) != expected_sha:
        raise ValueError("Signed recording SHA-256 differs")
    capture = json.loads(gzip.decompress(raw))
    meta = capture["meta"]
    if (meta["source"] != "java-direct" or meta["faults"] != 0 or not all(
        meta.get(key) is True
        for key in ("complete", "sourceUnchanged", "runtimeUnchanged", "inputsUnchanged")
    )):
        raise ValueError("A complete Java HTTP recording is required")
    output = {"referenceRevision": meta["referenceRevision"], "recordingSha256": expected_sha, "cases": []}
    for row in capture["cases"]:
        if row["endpoint"] != "/calc/calculate":
            continue
        for field in ("request", "decoded"):
            if sha(row[field + "Text"].encode("utf-8")) != row[field + "Sha256"]:
                raise ValueError(f"Recording row SHA-256 differs: {row['id']}")
        if sha(base64.b64decode(row["rawBodyBase64"], validate=True)) != row["rawBodySha256"]:
            raise ValueError(f"Raw recording row SHA-256 differs: {row['id']}")
        output["cases"].append({key: row[key] for key in ("id", "requestText", "httpStatus", "decodedText")})
    ids = [case["id"] for case in output["cases"]]
    if not ids or len(ids) != len(set(ids)):
        raise ValueError("Formula HTTP case IDs are missing or duplicated")
    return output, meta["runtimeIdentity"]["artifacts"]


def verify_runtime(runtime, artifacts):
    for name in ARTIFACTS:
        filename = Path(name).name
        hashes = [digest for path, digest in artifacts.items() if PureWindowsPath(path).name == filename]
        if len(hashes) != 1 or hashes[0] != sha((runtime / name).read_bytes()):
            raise ValueError(f"Reference runtime JAR is missing or changed: {name}")


@contextmanager
def java_probe(java, runtime, scratch, javac=None):
    with tempfile.TemporaryDirectory(prefix="formula-oracle-", dir=scratch) as directory:
        source = Path(directory) / "FormulaOracle.java"
        source.write_text(JAVA_SOURCE, encoding="utf-8")
        classpath = os.pathsep.join(str(runtime / name) for name in ARTIFACTS)
        if javac:
            compiler = subprocess.run(
                [javac, "--release", "17", "-cp", classpath, "-d", directory, str(source)],
                capture_output=True, encoding="utf-8", timeout=45,
            )
            if compiler.returncode:
                raise ValueError(f"Reference probe compilation failed: {compiler.stderr.strip()}")
            command = [java, "-cp", directory + os.pathsep + classpath, "FormulaOracle"]
        else:
            command = [java, "-cp", classpath, str(source)]

        def run(stdin, *args):
            process = subprocess.run([*command, *args], input=stdin, capture_output=True,
                                     encoding="utf-8", timeout=45)
            if process.returncode:
                raise ValueError(f"Reference JVM exited with {process.returncode}: {process.stderr.strip()}")
            return process.stdout.splitlines()

        yield run


def run_oracle(probe, cases):
    stdin = "".join(f"{encoded(row['expression'])} {encoded(row.get('vars', ''))}\n" for row in cases)
    values = probe(stdin)
    if len(values) != len(cases):
        raise ValueError("The reference process did not return one result per case")
    return values


def error_function_coefficients(probe):
    fields = {}
    for row in probe("", "--coefficients"):
        name, values = row.split(" ", 1)
        fields[name] = [float(value) for value in values.split(",")]
    coefficients = {}
    for key, prefix, letters in (
        ("erf", "erfImp", "ABCDEFGHIJKLMN"), ("inverse", "ervInvImp", "ABCDEFG")
    ):
        coefficients[key] = []
        for letter in letters:
            numerator, denominator = (fields.pop(prefix + letter + part) for part in "nd")
            coefficients[key].append({"numerator": numerator, "denominator": denominator})
    if fields:
        raise ValueError("Unexpected reference coefficient fields")
    return coefficients


def verify_random_cases(rows, values):
    for row, result in zip(rows, values, strict=True):
        number = float(result)
        allowed_values = row.get("values")
        if (not math.isfinite(number)
            or "lower" in row and number < row["lower"]
            or "upper" in row and number > row["upper"]
            or "upperExclusive" in row and number >= row["upperExclusive"]
            or row.get("integer") and not number.is_integer()
            or allowed_values is not None and number not in allowed_values):
            raise ValueError(f"Unexpected draw for {row['expression']}: {result}")


def elementary_values(probe):
    result = {}
    for row in probe("", "--elementary-values"):
        name, values = row.split(" ", 1)
        result.setdefault(name, []).append(
            [float(value) if value != "NaN" else None for value in values.split(",")]
        )
    if set(result) != {"direct", "asin", "acos", "atan", "acot", "asec", "acsc", "lambert"}:
        raise ValueError("Missing reference elementary values")
    [result["lambert"]] = result["lambert"]
    return result


def special_function_coefficients(probe):
    result = {}
    for row in probe("", "--special-functions"):
        name, values = row.split(" ", 1)
        result[name] = [float(value) for value in values.split(",")]
    return result


def verify_operator_samples(catalogue, cases):
    types = {"<Operator>", "<Boolean Operator>", "<Bitwise Operator>", "<Binary Relation>"}
    symbols = {row["name"] for row in catalogue if row["type"] in types}
    spellings = "|".join(map(re.escape, sorted(symbols, key=lambda token: (-len(token), token))))
    tokens = re.compile(r"(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|(" + spellings + ")")
    covered = {
        match.group(1)
        for row in cases if not row["result"].startswith("error:") and math.isfinite(float(row["result"]))
        for match in tokens.finditer(row["expression"])
        if match.group(1)
    }
    if missing := symbols - covered:
        raise ValueError(f"Missing finite reference operator samples: {', '.join(sorted(missing))}")
    return len(symbols)


def finite_function_samples(cases):
    return sampled_functions(row for row in cases
                             if not row["result"].startswith("error:") and math.isfinite(float(row["result"])))


def sampled_functions(cases):
    return {
        match.group(1)
        for row in cases
        if (match := re.match(r"\s*([A-Za-z][A-Za-z0-9_]*[+-]?)\s*\(", row["expression"]))
    }


def verify_or_write(path, value, write, *, compact_rows=False):
    if write:
        if compact_rows:
            rows = ("  " + json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in value)
            output = "[\n" + ",\n".join(rows) + "\n]"
        else:
            output = json.dumps(value, ensure_ascii=False, indent=2)
        path.write_text(output + "\n", encoding="utf-8", newline="\n")
    elif load(path) != value:
        raise ValueError(f"Fixture differs: {path.relative_to(ROOT).as_posix()}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--recording", type=Path, required=True)
    parser.add_argument("--recording-sha256", required=True)
    parser.add_argument("--additional-recording", type=Path, action="append", default=[])
    parser.add_argument("--additional-recording-sha256", action="append", default=[])
    parser.add_argument("--java", default="java", help="Java 17+ JDK, supporting single-file source execution")
    parser.add_argument("--javac", help="Compile the probe with this JDK and execute it with the supplied Java 17+ runtime")
    parser.add_argument("--runtime", type=Path, required=True, help="Reference BOOT-INF directory")
    parser.add_argument("--write", action="store_true", help="refresh the generated reference fixtures")
    args = parser.parse_args()
    if len(args.additional_recording) != len(args.additional_recording_sha256):
        parser.error("Supply one --additional-recording-sha256 for each --additional-recording")

    http, artifacts = project_signed_capture(args.recording, args.recording_sha256)
    runtime = args.runtime.resolve(strict=True)
    verify_runtime(runtime, artifacts)
    recording_hashes = [http["recordingSha256"]]
    case_ids = {row["id"] for row in http["cases"]}
    for recording, digest in zip(args.additional_recording, args.additional_recording_sha256, strict=True):
        if digest in recording_hashes:
            raise ValueError("Duplicate formula recording")
        additional, additional_artifacts = project_signed_capture(recording, digest)
        verify_runtime(runtime, additional_artifacts)
        if additional["referenceRevision"] != http["referenceRevision"]:
            raise ValueError("Supplementary formula recording uses a different reference revision")
        ids = {row["id"] for row in additional["cases"]}
        if case_ids & ids:
            raise ValueError("Supplementary formula recording repeats an existing case ID")
        case_ids.update(ids)
        recording_hashes.append(digest)
        http["cases"].extend(additional["cases"])
    http["recordingSha256s"] = recording_hashes
    del http["recordingSha256"]
    matrix = load(MATRIX)
    operators = load(OPERATOR_CASES)
    numbers = load(NUMBER_CASES)
    special = load(SPECIAL_CASES)
    fixed_cases = matrix["cases"] + operators + numbers + special
    random_cases = load(RANDOM_CASES)
    help_rows = load(CATALOGUES / "mxparser-4.4.2-formula.json")
    names = [row["name"] for row in help_rows if row["type"] in ("<Unit>", "<Constant Value>")]
    if len(names) != len(set(names)):
        raise ValueError("Duplicate constants or units in reference help")
    scratch = args.recording.resolve(strict=True).parent
    with java_probe(args.java, runtime, scratch, args.javac) as probe:
        values = run_oracle(probe, fixed_cases + [{"expression": name} for name in names] + random_cases * 8)
        coefficients = error_function_coefficients(probe)
        elementary = elementary_values(probe)
        special_coefficients = special_function_coefficients(probe)
    verify_runtime(runtime, artifacts)
    constant_start = len(fixed_cases)
    constant_end = constant_start + len(names)
    verify_random_cases(random_cases * 8, values[constant_end:])
    random_names = {row["name"] for row in help_rows if row["type"] == "<Random Variable>"}
    if random_names != {row["expression"] for row in random_cases if row["expression"].startswith("[")}:
        raise ValueError("Random-variable cases differ from the reference help catalogue")
    matrix["referenceRevision"] = http["referenceRevision"]
    for row, value in zip(fixed_cases, values[:constant_start], strict=True):
        previous = row.get("result")
        if (previous is None or previous.startswith("error:") or value.startswith("error:")
                or float(previous).hex() != float(value).hex()):
            row["result"] = value
    operator_count = verify_operator_samples(help_rows, fixed_cases)
    calculus = {row["name"] for row in help_rows if row["type"] == "<Calculus Operator>"}
    variadic = {row["name"] for row in help_rows if row["type"] == "<Variadic Function>"}
    probability = {"pUni", "cUni", "qUni", "pNor", "cNor", "qNor", "erf", "erfc", "erfInv", "erfcInv"}
    functions = {row["name"] for row in help_rows if row["type"].endswith(" Function>")}
    covered = finite_function_samples(fixed_cases) | sampled_functions(random_cases)
    if missing := (calculus | functions) - covered:
        raise ValueError(f"Missing finite or random-range reference case: {', '.join(sorted(missing))}")
    constants = {}
    for name, result in zip(names, values[constant_start:constant_end], strict=True):
        if name == "[NaN]" and result == "NaN":
            continue
        number = float(result)
        if not float("-inf") < number < float("inf"):
            raise ValueError(f"Nonfinite reference constant or unit: {name}")
        constants[name] = number
    verify_or_write(HTTP_CASES, http, args.write)
    verify_or_write(MATRIX, matrix, args.write)
    verify_or_write(OPERATOR_CASES, operators, args.write, compact_rows=True)
    verify_or_write(NUMBER_CASES, numbers, args.write, compact_rows=True)
    verify_or_write(SPECIAL_CASES, special, args.write, compact_rows=True)
    verify_or_write(CATALOGUES / "mxparser-4.4.2-constants.json", constants, args.write)
    verify_or_write(COEFFICIENTS, coefficients, args.write)
    verify_or_write(ELEMENTARY_VALUES, elementary, args.write)
    verify_or_write(SPECIAL_COEFFICIENTS, special_coefficients, args.write)
    print(json.dumps({"signedHttpCases": len(http["cases"]), "referenceMatrix": len(matrix["cases"]),
                      "constantsAndUnits": len(constants), "calculusOperators": sorted(calculus),
                      "probabilityFunctions": sorted(probability), "operatorAndElementaryCases": len(operators),
                      "operators": operator_count, "variadicFunctions": len(variadic),
                      "numberTheoryAndVariadicCases": len(numbers), "catalogueFunctions": len(functions),
                      "specialFunctionCases": len(special),
                      "randomCases": len(random_cases), "randomDraws": len(random_cases) * 8,
                      "referenceRevision": http["referenceRevision"]}))


if __name__ == "__main__":
    main()

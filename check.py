"""Recalculate line-onset errors from a paired CSV, without audio or a model."""
import argparse
import csv
from pathlib import Path
from typing import NamedTuple

COLUMNS = ["line_id", "reference_ms", "predicted_ms"]
FIXTURE = Path(__file__).with_name("onsets.csv")


class Onset(NamedTuple):
    line: int
    reference: int
    predicted: int

    @property
    def error(self):
        """Positive values mean the displayed line began late."""
        return self.predicted - self.reference


def load_pairs(path):
    rows = []
    with path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.reader(stream, strict=True)
        if next(reader, None) != COLUMNS:
            raise ValueError(f"Expected header {','.join(COLUMNS)}")
        for fields in reader:
            if len(fields) != 3 or not all(
                f.isascii() and f.isdecimal() and len(f) <= 12 for f in fields
            ):
                raise ValueError(f"CSV line {reader.line_num} needs three non-negative integers")
            row = Onset(*map(int, fields))
            if row.line != len(rows) + 1:
                raise ValueError(f"Missing or duplicated line ID at CSV line {reader.line_num}")
            if rows and (row.reference <= rows[-1].reference or row.predicted <= rows[-1].predicted):
                raise ValueError(f"Start times must increase at CSV line {reader.line_num}")
            rows.append(row)
    if not rows:
        raise ValueError("No paired lines")
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv_file", type=Path, nargs="?", default=FIXTURE)
    args = parser.parse_args()
    try:
        rows = load_pairs(args.csv_file)
    except (OSError, ValueError, csv.Error) as exc:
        parser.error(str(exc))
    if args.csv_file.resolve() == FIXTURE.resolve() and len(rows) != 8:
        parser.error("The bundled exercise has exactly 8 lines")
    worst = max(rows, key=lambda row: abs(row.error))
    mae = sum(abs(row.error) for row in rows) / len(rows)
    print("Line    Reference    Prediction    Delta (ms)")
    for row in rows:
        print(f"{row.line:4} {row.reference:12} {row.predicted:13} {row.error:+9}")
    print(f"n={len(rows)}  MAE={mae:.3f} ms  max={abs(worst.error)} ms (line {worst.line})")


if __name__ == "__main__":
    main()

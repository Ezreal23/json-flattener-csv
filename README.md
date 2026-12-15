# Nested JSON Flattener to Dotted CSV

[![make.fun · u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![rank](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/Ezreal23/json-flattener-csv/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![reward](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/Ezreal23/json-flattener-csv/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)

Flattens a JSON array of objects into one CSV table: nested plain objects
become dotted column names (`user.name`, `a.b.c`), arrays stay compact JSON
in one cell, null and missing fields are empty cells, and the columns are
every name any row has, sorted in JavaScript's default string order. Fields
are quoted exactly when they contain a comma, a double quote, LF or CR
(inner quotes doubled), and every line ends with one LF.

## Run

```sh
node main.ts
```

Reads the one file in `$MAKEFUN_INPUT_DIR` (or `/input`) and writes the
matching `.out` file to `$MAKEFUN_OUTPUT_DIR` (or `/output`). Node.js 22,
standard library only.

## License

MIT — see [LICENSE](LICENSE).

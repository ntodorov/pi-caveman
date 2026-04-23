# pi-caveman

Pi package that bundles:

- Caveman skills from `JuliusBrussee/caveman`
- A pi extension that auto-loads caveman each session
- Native pi command: `/caveman-status`

## Included skills

- `caveman`
- `caveman-help`
- `caveman-commit`
- `caveman-review`
- `compress`

## Included extension behavior

- Auto-load caveman mode on session start
- `/caveman [off|lite|full|ultra|wenyan-lite|wenyan|wenyan-ultra]`
- `/normal`
- `/caveman-status`
- Aliases:
  - `/caveman-help` -> `/skill:caveman-help`
  - `/caveman-commit` -> `/skill:caveman-commit`
  - `/caveman-review` -> `/skill:caveman-review`
  - `/caveman:compress <file>` -> `/skill:compress <file>`

## Config

Environment variable:

```bash
export CAVEMAN_DEFAULT_MODE=ultra
```

Config file:

```json
{ "defaultMode": "lite" }
```

Path:

- `~/.config/caveman/config.json`

Priority:

1. `CAVEMAN_DEFAULT_MODE`
2. `~/.config/caveman/config.json`
3. default `full`

## Attribution

This package wraps and redistributes caveman skill content from the upstream project:

- https://github.com/JuliusBrussee/caveman

Upstream license is MIT. This package adds pi-specific packaging and auto-load extension behavior.

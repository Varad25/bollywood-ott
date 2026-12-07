# Hidden Gems — draft catalog for the Stremio addon (DRAFT, not live)

Prepared 2026-11-11 (America/Los_Angeles) after the user asked for side home
projects and Cosmo proposed a "Hidden Gems" second catalog for the Stremio
addon (main chat, 2026-11-11 22:50 UTC). The user has NOT chosen a project
yet — do not build/push this until he says yes.

Taste anchor: Last Man in Tower (2026, Zee5) — quiet, story-driven.
English is fine if the vibe fits; Hindi-first. None of these is in the
current catalog (checked 2026-11-11 against catalog-data.json — 84 titles —
and titles.json — 24 entries; exact-name check) and none is on the
already-watched list (Dune: Part Two, Top Gun: Maverick, Amar Singh
Chamkila). No horror. All 11 verified against Cinemeta
(v3-cinemeta.strem.io, the same source enrich.js uses) on 2026-11-11:
exact name match + year within 1, so the existing enrich pipeline will
match them — EXCEPT the two flagged below.

## Titles (name as Cinemeta lists it | year to use | IMDb ID | one line)

1. Masaan | 2015 | tt4635372 | Varanasi, two families, grief and dignity — the closest in tone to Last Man in Tower.
2. Newton | 2017 | tt6484982 | A polling officer's quiet, stubborn day in a Naxal-area village; dry humour, no speeches.
3. Photograph | 2019 | tt7778680 | Ritesh Batra; a Mumbai photographer and a migrant worker, almost nothing happens — deliberately.
4. Hotel Salvation | 2016 | tt5997928 | Listed as "Mukti Bhawan" in India. A son takes his father to Varanasi to die. FLAG: Cinemeta's name is "Hotel Salvation", so enrich.js's exact-name match on "Mukti Bhawan" would MISS it — enter it as "Hotel Salvation" or add an OVERRIDES entry like the Manmarziyaan one in enrich.js.
5. A Death in the Gunj | 2017 | tt5918074 | Konkona Sen Sharma; a shy young man unravels on a family trip. Use 2017 (Cinemeta year; premiered 2016).
6. Sir | 2020 | tt7142506 | A Mumbai domestic worker dreams of fashion design; her employer notices. Use 2020 (Cinemeta year; festival 2018) — listing 2018 would fail enrich.js's within-1-year filter.
7. Eeb Allay Ooo! | 2019 | tt9343754 | A young migrant hired to shoo monkeys off Delhi's government buildings; absurd, deadpan, quiet.
8. Soni | 2018 | tt6078866 | Two Delhi policewomen, one night-shift patrol at a time; Netflix original, small and observational.
9. Court | 2014 | tt3717068 | Marathi/Hindi; a folk singer's trial drags through the lower courts. Slow, wry, very Last Man in Tower in patience.
10. Ship of Theseus | 2013 | tt1773764 | Three stories about identity and organ donation. Use 2013 (Cinemeta year; premiered 2012). The most demanding pick here — flag it as such.
11. Ankhon Dekhi | 2013 | tt3614516 | Rajat Kapoor; a Delhi patriarch decides to believe only what he sees with his own eyes. Gentle, funny, philosophical.

## What building it takes (for delivery, once he approves)

- New data file (e.g. hidden-gems.json) with these 11, a new catalog id
  (e.g. "ab-hidden-gems") declared in addon.js buildCatalogs(), and a
  branch in catalogMetas() — same pattern as the existing ab-new /
  ab-alerts branches. The IMDb-only filter already applies, and all 11
  carry tt IDs, so nothing gets dropped.
- Run `npm run build` (enrich.js) to confirm all 11 match, then push to
  Varad25/bollywood-ott main per the pull-first rule — but ONLY on his
  yes; this is a new catalog, not a daily-alert push.
- Do NOT claim it is in his Stremio until the push is verified live on
  GitHub Pages (lesson from 2026-11-09).

## NOT verified

- Where each title currently streams (Netflix/Prime/etc.) — not checked.
  Stream addons attach via the IMDb ID, so availability is a Stremio
  lookup at watch time, not a catalog fact. Do not state a platform.
- Whether he has already seen any of these — he said he has seen most
  mainstream Indian films; these are deliberately non-mainstream, but
  ask him to strike any he has seen before building.

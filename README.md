# Outrider's RNG

<div align="center">

[![Part of Outrider's Outpost](https://img.shields.io/badge/Part%20of-Outrider%27s%20Outpost-7000d6?style=for-the-badge)](https://0utrider.github.io/outpost/)
[![Available on Foundry Package Browser](https://img.shields.io/badge/Foundry-Package%20Page-7000d6?style=for-the-badge)](https://foundryvtt.com/packages/outrider-rng)

</div>

Cryptographically secure dice for Foundry VTT, with a roll history for every player. Works in any game system.

<p align="center"><img src="media/roll-history.webp" width="600" alt="The roll history window: each player's d20 count, average, natural 20s and 1s, and a chart of how often each number came up"></p>

## Dice nobody can predict

Foundry rolls with a generator called Mersenne Twister. Its numbers are evenly spread, but each one follows from the ones before it. This module replaces it with your browser's cryptographic generator (WebCrypto), which takes its randomness from the operating system, so past rolls say nothing about the next one.

It works as soon as you turn it on, with no account and no outside service. Fair dice still have streaks.

## Roll history

See how the d20s have been treating you, for today, the last 30 days or all time: the spread against a fair die, natural 20s and 1s, the average and the longest run of 15 or higher. Open it from **Configure Settings → Outrider's RNG → Open Roll History**, or with the **RNG Roll History** macro.

- Players see their own history, the GM sees everyone's. The GM can also keep it to GMs only, or switch it off.
- Blind, GM and whispered rolls are kept in the GM's browser and shown only to the GM.
- If [Dicer](https://github.com/roileaf/dicer)'s Roll stats are on, the button and the macro open Dicer's window. A GM with Fate on gets this module's window.

## Fate

Sometimes a player has had a miserable night and could use a break. Fate lets the GM bless or curse a player's dice. It is off until a GM turns it on.

<p align="center"><img src="media/fate.webp" width="720" alt="The Fate page in the settings: each player set to Blessed, Off or Cursed, with a strength and a line that says what it does"></p>

- **Per player:** Blessed, Off or Cursed, with a strength from 0 to 100%. The settings say what that does to the rolls, and warn you when the table is likely to notice.
- **On pf2e and sf2e**, a check against a DC that would go the wrong way is changed as often as the strength says. The number on the die and the modifier still add up to the total.
- **Other dice and other systems** get a lighter touch: the lowest quarter (Blessed) or highest quarter (Cursed) of a die is sometimes rolled once more. Dice typed in or rolled by hand are left alone.

<img src="media/fate-tags.webp" width="292" align="right" alt="Two rolls in chat, one with a gold Favored by the Dawn tag and one with a violet Cursed tag">

**Tags** can mark the rolls of blessed and cursed players in chat, for GMs only or for everyone, with titles of your own. They are off by default.

**What players can find out**

- The settings are stored encrypted in the world, and the key stays in Gamemaster browsers. With tags for everyone, players see who is blessed or cursed, but not how strongly.
- The module's code is public, so players can know that the feature exists. Someone who changes their own client, or who watches many rolls, could work out that something is going on.

**What it needs**

- HTTPS or localhost, and an active GM who has the key. Otherwise the dice roll as usual.
- A second Gamemaster gets the key by itself while one who has it is connected. If nobody has it, **Start over** makes a new key and turns everyone off.

Please use it with care. Players trust that the dice are honest, and the goal is a good time for everyone, not steering outcomes.

<br clear="both">

## Test it yourself

The macros roll thousands of dice and show you the result: how often each face of a d20 or d6 comes up, a heat map of 1,000 d20s with the streaks marked, and a streak count next to Mersenne Twister. They are in the Macros tab under **Outrider's Mods / RNG**, and in the module's compendium.

<p align="center"><img src="media/heat-map.webp" width="720" alt="The 1000d20 Heat Map macro: a grid of a thousand d20 results, with colored borders on streaks"></p>

## Settings

The settings (GM only) are in the panel of [Outrider's Outpost](https://github.com/0utrider/outpost), a separate free module with one settings window for every Outrider module: **Configure Settings → Outrider's RNG → Open Settings Panel**. Fate has a page of its own there, behind **Open Fate**.

Without Outpost this module keeps working on the settings it has, but they cannot be changed. A later update will require Outpost.

## Installation

Search for "Outrider's RNG" in Foundry's module browser, or paste this manifest URL into **Add-on Modules → Install Module**:

```
https://github.com/0utrider/outrider-rng/releases/latest/download/module.json
```

Needs Foundry 14 or newer. On Foundry 13 and older, use a [1.0 release](https://github.com/0utrider/outrider-rng/releases/tag/v1.0.1).

## For developers

The module sets `CONFIG.Dice.randomUniform` to a version backed by `crypto.getRandomValues`, and points the "Mersenne Twister" choice in Dice Configuration at it. Fate wraps the die roll, through [libWrapper](https://foundryvtt.com/packages/lib-wrapper) when it is installed.

## Credits and license

Roll history is adapted from [Dicer](https://github.com/roileaf/dicer) by Roi Horowitz, GPL v3. This module is GPL-3.0-or-later, see [LICENSE](LICENSE).

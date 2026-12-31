# Outrider's RNG

<div align="center">

[![Part of Outrider's Outpost](https://img.shields.io/badge/Part%20of-Outrider%27s%20Outpost-7000d6?style=for-the-badge)](https://0utrider.github.io/outpost/)
[![Available on Foundry Package Browser](https://img.shields.io/badge/Foundry-Package%20Page-7000d6?style=for-the-badge)](https://foundryvtt.com/packages/outrider-rng)

</div>

This is a Foundry VTT module that replaces the default Mersenne Twister RNG with a WebCrypto cryptographically secure RNG.

Foundry Package: https://foundryvtt.com/packages/outrider-rng

## Why?

Foundry uses Mersenne Twister (MT) by default, which can create predictable results due to a static RNG seed on load. WebCrypto (WC) cannot be predicted, as its randomness comes from the operating system, which keeps refreshing it. Fair dice can still make roll streaks.

Outrider RNG provides high quality randomness with no external dependencies.

## Features

- Cryptographically secure randomness
- No setup, dependencies or API keys needed for the randomness
- Covers the "Mersenne Twister" choice in Dice Configuration too
- Roll history: each player's d20 results for today, 30 days or all time
- Fate: an optional, GM-only nudge toward a blessing or a curse, off by default
- Works on all modern browsers
- Foundry VTT v14+ (v13 and older installs can stay on the v1.0.x releases)

## Installation

Easy Method: search for "Outrider's RNG" in Foundry VTT

Manifest URL: paste this into **Add-on Modules → Install Module**:

```
https://github.com/0utrider/outrider-rng/releases/latest/download/module.json
```

Manual Method:
1. Download or clone this module.
2. Zip the folder so the root contains `module.json`.
3. In Foundry:  
   **Add-on Modules → Install Module → Choose File**
4. Enable the module in your world.

## How it works

This module overrides:

```js
CONFIG.Dice.randomUniform
```

with a version backed by `crypto.getRandomValues` instead of Foundry's default Mersenne Twister.

Fate also wraps the die roll itself, through [libWrapper](https://foundryvtt.com/packages/lib-wrapper)
when it is installed. libWrapper is optional.

## Roll history

Open it from **Configure Settings → Outrider's RNG → Open Roll History**, or with the
**RNG Roll History** macro. It counts the d20s from
chat rolls and shows the spread against a fair die, natural 20s and 1s, and streaks.

- Players see only their own history. The GM sees everyone's, and can keep the window to GMs only.
- Blind, GM and whispered rolls are kept in the GM's browser, and only the GM sees them.
- Players can clear their own record. The GM can clear anyone's and start a new session.
- If [Dicer](https://github.com/roileaf/dicer)'s Roll stats are on, the button and the macro open
  Dicer's window. A GM with Fate on gets this module's window instead.

The GM can switch history off in the settings.

## Settings

The settings (GM only) are in the panel of [Outrider's Outpost](https://github.com/0utrider/outpost), a
separate free module: **Configure Settings → Outrider's RNG → Open Settings Panel**. Without Outpost this
module keeps working on the settings it has, but they cannot be changed. The GM sees where to get it.

## Fate

Fate lets the GM tilt the dice a little for one player, for the good of the game. It is off until a GM
turns it on, and only the GM can see who it applies to, unless the GM chooses to show it. Open it with
**Open Fate** in the settings.

Please use it with care. Players trust that the dice are honest, and the goal is a good time for
everyone, not steering outcomes.

- Each user is **Blessed**, **Off** or **Cursed**, with a strength from 0 to 100.
- On pf2e and sf2e, a check against a DC that would go the wrong way is changed as often as the
  strength says. The natural plus the modifier still adds up to the total shown.
- Other dice: the lowest quarter (Blessed) or highest quarter (Cursed) is sometimes rolled once more.
  This is much gentler.
- Dice typed in or rolled by hand are left alone.
- Rolls by a blessed or cursed user can carry a tag in chat: none (the default), for GMs only, or for
  everyone. The GM can give each tag a title of up to 24 characters.

What players can and cannot see:

- The settings are stored encrypted in the world. The key stays in Gamemaster browsers.
- With tags for GMs only, nothing about them leaves the GM's browser. With tags for everyone, players see who
  is blessed or cursed, but not how strongly.
- Fate needs HTTPS or localhost, and an active GM. Without them, or without the key, dice roll as usual.
- A second Gamemaster's browser gets the key by itself while one that has it is connected. If none has it,
  **Start over** makes a new key and turns everyone off.
- When nudges are still set and you have been away for a day, the GM gets a short notice. It can be turned off.
- The module's code is public, so players can know the feature exists. Someone who changes their own
  client, or who watches many rolls, could work out that something is going on.

## Outrider's Mods

The macro pack joins the shared, brand-violet **Outrider's Mods** compendium folder alongside
every other installed Outrider module, once the active GM's client syncs on install or update.

The macros are also copied into the world, under **Outrider's Mods / RNG** in the Macros tab, with
Observer permission for players.

## Credits

Roll history is adapted from [Dicer](https://github.com/roileaf/dicer) by Roi Horowitz, GPL v3.

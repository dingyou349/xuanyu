# Historical tarot artwork

The application bundles optimized WebP and JPEG images so the card faces work offline.
`historical-sources.json` records the source page, stated license, and SHA-256 of
the artwork listed below. `web/scripts/import-historical-tarot.py` documents
the card-to-source mapping and pinned upstream revisions.

- **Rider–Waite–Smith (`rws`, 78).** Pamela Colman Smith's 1909 Pam-A
  deck, originally published by Rider & Company. The app bundles 1,000-pixel-high
  JPEGs from the historical scans prepared by Steve P. and catalogued as public
  domain. [TarotCards sources](https://github.com/mixvlad/TarotCards/blob/840b84d012c6b74dc1634fa2d00d1b21f5b28093/SOURCES.md#rider-waite-tarot-deck)
- **Oswald Wirth (`wirth`, 22).** The Bibliothèque nationale de France scans
  of the 1889 deck, marked public domain on the individual source pages. The app
  bundles 1,000-pixel-high JPEGs. [Wikimedia Commons collection](https://commons.wikimedia.org/wiki/Category:Oswald_Wirth_tarot_deck)
- **Falconnier–Wegener (`egyptian`, 22).** Maurice Otto Wegener's illustrations
  for Robert Falconnier's 1896 book. The 360-pixel-wide JPEGs are encoded from
  Marselia's copies of the CC0 scans. [Wikimedia Commons collection](https://commons.wikimedia.org/wiki/Category:Egyptian_Tarot_(Falconnier)) · [Marselia scan catalog](https://marselia.app/tarot-decks/falconnier-egyptian)
- **Marseille (`marseille-noblet`, 78):** colored woodcut tracings from
  [Woodcut tarot](https://github.com/SONDLecT/woodcut-tarot/tree/e017dd5c8eb6991b53325f69c53acd9568d63201),
  dedicated under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
  The source describes 73 cards based on the Jean Noblet deck and the missing
  Six through Ten of Wands based on the Jacques Viéville deck. Its original
  scans are held by the Bibliothèque nationale de France in
  [Noblet](https://gallica.bnf.fr/ark:/12148/btv1b105109641) and
  [Viéville](https://gallica.bnf.fr/ark:/12148/btv1b10510963k) albums.
- **Visconti-Sforza (`visconti`, 73):** the public-domain reproductions listed
  in the [Wikimedia Commons collection](https://commons.wikimedia.org/wiki/Category:Pierpont_Morgan-Bergamo_Visconti-Sforza_Tarot),
  sourced through the pinned [TarotCards catalog](https://github.com/mixvlad/TarotCards/tree/840b84d012c6b74dc1634fa2d00d1b21f5b28093/tarot/visconti-sforza).
  Commons identifies the images as scans by David Madore of a printed facsimile;
  the individual Commons file pages describe their public-domain status and
  explain that reuse rules for reproductions may differ by jurisdiction. The
  Devil, Tower, Knight of Coins and Three of Swords are missing from the historic
  deck; the King of Cups is absent from this scan set. Those five show symbols.
- **Minchiate (`minchiate`, 91):** files from the
  [Wikimedia Commons collection of the Baragioli deck](https://commons.wikimedia.org/wiki/Category:Minchiate_card_deck_-_Florence_-_1860-1890),
  digitized from the [BnF album](https://gallica.bnf.fr/ark:/12148/btv1b105161123)
  and marked public domain on their individual file pages. The imported set
  contains 56 suit cards, 20 virtues/elements/zodiac cards and 15 unambiguous
  trumps. Six remaining entries in the application's modernized card model
  do not have a reliable one-to-one historical match and show symbols.
- **Petit Lenormand (`lenormand-dondorf`, 36):** a nineteenth-century B. Dondorf
  deck. Thirty-five individual faces are from the public-domain
  [BnF/Gallica scan set on Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Jeu_de_cartomancie_-_jeu_de_cartes,_estampe_-_btv1b105431980).
  The BnF set lacks card 32 (Moon); that face is cropped from the
  [British Museum scan of the same deck](https://commons.wikimedia.org/wiki/File:Print,_playing-card_(BM_1896,0501.308_1).jpg),
  which Commons also marks as a public-domain reproduction. The importer records
  its crop rectangle and the individual files retain the historical card numbers.
- **Playing cards (`cartomancy`, 52):** the standard French-suited faces from
  [Playing Cards](https://github.com/rnvannatta/playing-cards/tree/fd0bc8103255def0f7656f475a56db5a80e713b6),
  published under CC0 1.0 and based on public-domain playing-card artwork.
  These are standard playing cards, not substitutes for the other oracle decks.

Card artwork is matched by semantic card identifier, not by the displayed
number: Marseille and later tarot traditions may place Justice and Strength at
different numbers, and Minchiate has a different sequence of trumps.

Run `python web/scripts/import-historical-tarot.py --refresh-scans` from the
repository root to regenerate the RWS, Wirth and Egyptian JPEGs and update their
checksums. Append the deck name (`rws`, `wirth` or `egyptian`) to refresh one deck.

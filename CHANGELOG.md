# Changelog

## [0.5.1](https://github.com/GoldenTRF/FCookBook/compare/v0.5.0...v0.5.1) (2027-01-01)


### Features

* **guide:** add the «Инструкция» page with screenshots ([#262](https://github.com/GoldenTRF/FCookBook/issues/262)) ([f0f20e1](https://github.com/GoldenTRF/FCookBook/commit/f0f20e1fc18d574591e291278c2a56d24db68086))


### Documentation

* **news:** add 0.5.1 notes ([#264](https://github.com/GoldenTRF/FCookBook/issues/264)) ([383eaab](https://github.com/GoldenTRF/FCookBook/commit/383eaabe26e2c63787cf52cbb72e313a79611b26))

## [0.5.0](https://github.com/GoldenTRF/FCookBook/compare/v0.4.1...v0.5.0) (2026-12-31)


### Features

* **auth:** login, registration and account status in the 0.5.0 design ([#181](https://github.com/GoldenTRF/FCookBook/issues/181)) ([#184](https://github.com/GoldenTRF/FCookBook/issues/184)) ([013ca42](https://github.com/GoldenTRF/FCookBook/commit/013ca42f31b5281c78069390c865d24a3a340d50))
* **db,ui:** default servings and difficulty, show «--:--» for missing time ([#146](https://github.com/GoldenTRF/FCookBook/issues/146)) ([#149](https://github.com/GoldenTRF/FCookBook/issues/149)) ([5039f98](https://github.com/GoldenTRF/FCookBook/commit/5039f9823df25eb86205864b4fa8230ba3762e99))
* **db:** add 0.5.0 recipe schema objects and text limits ([#130](https://github.com/GoldenTRF/FCookBook/issues/130)) ([#137](https://github.com/GoldenTRF/FCookBook/issues/137)) ([072ece5](https://github.com/GoldenTRF/FCookBook/commit/072ece5b3ed84a40d89fe7094ce15238b0e33569))
* **favourites:** ghost cards for hidden or deleted liked recipes ([#202](https://github.com/GoldenTRF/FCookBook/issues/202)) ([#209](https://github.com/GoldenTRF/FCookBook/issues/209)) ([d272bc1](https://github.com/GoldenTRF/FCookBook/commit/d272bc1a164ec00125c914536fa6d8d23ade00db))
* **groups:** «Группы» page, group page and stored group colours ([#173](https://github.com/GoldenTRF/FCookBook/issues/173)) ([#200](https://github.com/GoldenTRF/FCookBook/issues/200)) ([0a177ac](https://github.com/GoldenTRF/FCookBook/commit/0a177ace09ba4b2e0d481913a1d2613eb9352167))
* **groups:** administrators add other users' hidden recipes to their own groups ([#199](https://github.com/GoldenTRF/FCookBook/issues/199)) ([#246](https://github.com/GoldenTRF/FCookBook/issues/246)) ([491d8f3](https://github.com/GoldenTRF/FCookBook/commit/491d8f389cdb1194631e207d80c835d5d07d1bed))
* **groups:** recipe groups dialog, others' recipes, limits and ghosts ([#155](https://github.com/GoldenTRF/FCookBook/issues/155), [#164](https://github.com/GoldenTRF/FCookBook/issues/164), [#165](https://github.com/GoldenTRF/FCookBook/issues/165)) ([#220](https://github.com/GoldenTRF/FCookBook/issues/220)) ([0b8b1be](https://github.com/GoldenTRF/FCookBook/commit/0b8b1be4c8b44ea45d27569d274a2fc050a347f3))
* **navigation:** phone bottom bar with Избранное, my recipes, groups and all recipes ([#237](https://github.com/GoldenTRF/FCookBook/issues/237)) ([#239](https://github.com/GoldenTRF/FCookBook/issues/239)) ([048a289](https://github.com/GoldenTRF/FCookBook/commit/048a28905d88aefac730473055da5b4596b2d344))
* **recipes:** «Избранное» — private recipe likes ([#158](https://github.com/GoldenTRF/FCookBook/issues/158)) ([#208](https://github.com/GoldenTRF/FCookBook/issues/208)) ([1a6ca23](https://github.com/GoldenTRF/FCookBook/commit/1a6ca2365433638a81a8ef4334d0c256eb093063))
* **recipes:** create recipes in the wizard and migrate legacy units ([#195](https://github.com/GoldenTRF/FCookBook/issues/195)) ([#233](https://github.com/GoldenTRF/FCookBook/issues/233)) ([1487238](https://github.com/GoldenTRF/FCookBook/commit/148723858f6e990a292ea327dea00bb58ffd7c14))
* **recipes:** create-recipe wizard ingredient groups and the ⋯ menu ([#191](https://github.com/GoldenTRF/FCookBook/issues/191)) ([#232](https://github.com/GoldenTRF/FCookBook/issues/232)) ([0070f97](https://github.com/GoldenTRF/FCookBook/commit/0070f9720b5c00d24787dcb5ecbb08d8dfa70590))
* **recipes:** create-recipe wizard shell and stage «Основное» ([#189](https://github.com/GoldenTRF/FCookBook/issues/189)) ([#223](https://github.com/GoldenTRF/FCookBook/issues/223)) ([7e50239](https://github.com/GoldenTRF/FCookBook/commit/7e502394293bd045c98d7ce4dd2f3fd5446d05ef))
* **recipes:** create-recipe wizard stages «Состав», «Шаги» and «Готово» with local draft ([#190](https://github.com/GoldenTRF/FCookBook/issues/190), [#193](https://github.com/GoldenTRF/FCookBook/issues/193), [#194](https://github.com/GoldenTRF/FCookBook/issues/194)) ([#224](https://github.com/GoldenTRF/FCookBook/issues/224)) ([60f4c90](https://github.com/GoldenTRF/FCookBook/commit/60f4c9087e683dade0646a42f2eae5e47e180bc6))
* **recipes:** difficulty and cooking time filters in the filters panel ([#229](https://github.com/GoldenTRF/FCookBook/issues/229)) ([#244](https://github.com/GoldenTRF/FCookBook/issues/244)) ([e94ec03](https://github.com/GoldenTRF/FCookBook/commit/e94ec0368b4e3325c09a2d1645d1232f65817ceb))
* **recipes:** edit recipes in the wizard and remove the old recipe form ([#197](https://github.com/GoldenTRF/FCookBook/issues/197)) ([#236](https://github.com/GoldenTRF/FCookBook/issues/236)) ([4027319](https://github.com/GoldenTRF/FCookBook/commit/4027319d913a05031f52e4aa4857ea75b4385eb2))
* **recipes:** emoji reactions on recipes ([#179](https://github.com/GoldenTRF/FCookBook/issues/179)) ([#198](https://github.com/GoldenTRF/FCookBook/issues/198)) ([e3e86d4](https://github.com/GoldenTRF/FCookBook/commit/e3e86d481f12d0881d47b4ef50c82e4faa5d1366))
* **recipes:** filters panel on all recipe list pages ([#225](https://github.com/GoldenTRF/FCookBook/issues/225)) ([#243](https://github.com/GoldenTRF/FCookBook/issues/243)) ([04f4c5b](https://github.com/GoldenTRF/FCookBook/commit/04f4c5bb154a6ca1fb35113a7f2653fa24b317dd))
* **recipes:** one empty and «Ничего не найдено» state on all recipe lists ([#206](https://github.com/GoldenTRF/FCookBook/issues/206)) ([#211](https://github.com/GoldenTRF/FCookBook/issues/211)) ([5b3f75c](https://github.com/GoldenTRF/FCookBook/commit/5b3f75c33ddce727706ecce84ff082f79af6df4c))
* **recipes:** one recipe ⋯ menu on cards and the recipe page ([#203](https://github.com/GoldenTRF/FCookBook/issues/203)) ([#205](https://github.com/GoldenTRF/FCookBook/issues/205)) ([ba10907](https://github.com/GoldenTRF/FCookBook/commit/ba109078ff2b7edcf21f3cd959d1c92aa3c647af))
* **recipes:** one toast template for every notice ([#178](https://github.com/GoldenTRF/FCookBook/issues/178), [#210](https://github.com/GoldenTRF/FCookBook/issues/210)) ([#214](https://github.com/GoldenTRF/FCookBook/issues/214)) ([a667aa9](https://github.com/GoldenTRF/FCookBook/commit/a667aa96476cf32d539c6c2fc0639911ac4bf7f8))
* **recipes:** rebuild the recipe page to the 0.5.0 design ([#147](https://github.com/GoldenTRF/FCookBook/issues/147)) ([#156](https://github.com/GoldenTRF/FCookBook/issues/156)) ([6dfcd22](https://github.com/GoldenTRF/FCookBook/commit/6dfcd220deb5f6a739dc7db41299d9730b23ae95))
* **recipes:** wizard parsing, validation and local draft rules ([#188](https://github.com/GoldenTRF/FCookBook/issues/188)) ([#222](https://github.com/GoldenTRF/FCookBook/issues/222)) ([947079f](https://github.com/GoldenTRF/FCookBook/commit/947079f78da1a9b6badafcac7f53a00270bc8622))
* **recipes:** wizard UI specs and the full recipe save contract ([#186](https://github.com/GoldenTRF/FCookBook/issues/186), [#187](https://github.com/GoldenTRF/FCookBook/issues/187)) ([#221](https://github.com/GoldenTRF/FCookBook/issues/221)) ([af68ae8](https://github.com/GoldenTRF/FCookBook/commit/af68ae88e02da097147e74a3267c5496978f8244))
* **ui:** align app shell margins and allow up to four recipe columns ([#139](https://github.com/GoldenTRF/FCookBook/issues/139)) ([#144](https://github.com/GoldenTRF/FCookBook/issues/144)) ([d94492e](https://github.com/GoldenTRF/FCookBook/commit/d94492e81bdd6b3c72846927129e82aa1cb1e77b))
* **ui:** apply 0.5.0 color tokens and field borders ([#128](https://github.com/GoldenTRF/FCookBook/issues/128)) ([#131](https://github.com/GoldenTRF/FCookBook/issues/131)) ([b941b80](https://github.com/GoldenTRF/FCookBook/commit/b941b803631a27043aa8d1a83f00a8301727b57a))
* **ui:** rebuild desktop sidebar and add account menu ([#132](https://github.com/GoldenTRF/FCookBook/issues/132)) ([#135](https://github.com/GoldenTRF/FCookBook/issues/135)) ([8b6159d](https://github.com/GoldenTRF/FCookBook/commit/8b6159d0e65677a0a9a0c758e1278cd7f42d81fc))
* **ui:** rebuild phone and tablet navigation and add account page ([#133](https://github.com/GoldenTRF/FCookBook/issues/133)) ([#136](https://github.com/GoldenTRF/FCookBook/issues/136)) ([4093a32](https://github.com/GoldenTRF/FCookBook/commit/4093a329b293e2a20ce485cf8b112a9d560b719a))
* **ui:** rebuild recipe card with mock favourite and card action menu ([#138](https://github.com/GoldenTRF/FCookBook/issues/138)) ([#140](https://github.com/GoldenTRF/FCookBook/issues/140)) ([e80627e](https://github.com/GoldenTRF/FCookBook/commit/e80627e7d8278620fcfb375fcdc866faaeef23f3))
* **ui:** scroll to the top from the top bar title ([#145](https://github.com/GoldenTRF/FCookBook/issues/145)) ([#148](https://github.com/GoldenTRF/FCookBook/issues/148)) ([ccb95cf](https://github.com/GoldenTRF/FCookBook/commit/ccb95cfa519e884007a3afda85487451a5d8d810))
* **ui:** self-host Inter and Lora fonts ([#129](https://github.com/GoldenTRF/FCookBook/issues/129)) ([#134](https://github.com/GoldenTRF/FCookBook/issues/134)) ([9eb970e](https://github.com/GoldenTRF/FCookBook/commit/9eb970e4ebd6767eae43bc66b35431ddb78d114d))


### Bug Fixes

* **recipes:** hiding in the edit wizard keeps the published card in ghosts ([#259](https://github.com/GoldenTRF/FCookBook/issues/259)) ([a5a970d](https://github.com/GoldenTRF/FCookBook/commit/a5a970d5caa6818f0ae65f178ab38ec71714e61d))
* **release:** run propose and deploy after a reused CI verification ([#215](https://github.com/GoldenTRF/FCookBook/issues/215)) ([#219](https://github.com/GoldenTRF/FCookBook/issues/219)) ([fe010e2](https://github.com/GoldenTRF/FCookBook/commit/fe010e2d3c7349fa134b1d51d95eef5fc8f83268))


### Documentation

* **agents:** add implementation page per release to ADR 0018 ([#127](https://github.com/GoldenTRF/FCookBook/issues/127)) ([df88839](https://github.com/GoldenTRF/FCookBook/commit/df888395499d09c73fa878e45b7a8bbe09d2b364))
* **agents:** add the release skill with release checks and shipping steps ([#247](https://github.com/GoldenTRF/FCookBook/issues/247)) ([4eb7f40](https://github.com/GoldenTRF/FCookBook/commit/4eb7f4045a68734d7c95578353b52dc2f0bbac78))
* **agents:** close design issues on hand-off to implementation ([#176](https://github.com/GoldenTRF/FCookBook/issues/176)) ([a657988](https://github.com/GoldenTRF/FCookBook/commit/a6579884babd5b6400389677ab1208ae1aadd0af))
* **agents:** cut agent run cost and fix workflow drift ([#161](https://github.com/GoldenTRF/FCookBook/issues/161)) ([#162](https://github.com/GoldenTRF/FCookBook/issues/162)) ([5d19ca0](https://github.com/GoldenTRF/FCookBook/commit/5d19ca074674f9479dce932afe883a43f21b6e70))
* **agents:** cut agent run cost with a tool-call budget ([#217](https://github.com/GoldenTRF/FCookBook/issues/217)) ([#218](https://github.com/GoldenTRF/FCookBook/issues/218)) ([7eca292](https://github.com/GoldenTRF/FCookBook/commit/7eca2923f7f3349f2aa11db785dcd5087e248cce))
* **agents:** draw only the differences for repeated pages ([#207](https://github.com/GoldenTRF/FCookBook/issues/207)) ([#213](https://github.com/GoldenTRF/FCookBook/issues/213)) ([9f187a0](https://github.com/GoldenTRF/FCookBook/commit/9f187a02d2d4c1b60974316e0e4634e2ed868021))
* **agents:** mark dark Login input contrast resolved in ADR 0018 ([#124](https://github.com/GoldenTRF/FCookBook/issues/124)) ([ec67607](https://github.com/GoldenTRF/FCookBook/commit/ec676076b8ef09995fd6019890a8e9fdeb735fa8))
* **agents:** record Figma color token alignment in ADR 0018 ([#123](https://github.com/GoldenTRF/FCookBook/issues/123)) ([54923e7](https://github.com/GoldenTRF/FCookBook/commit/54923e7198ec7de1b60dc55d8dcca7e48d1d0bb0))
* **agents:** rules for the Figma proposals page «Предложения» ([#153](https://github.com/GoldenTRF/FCookBook/issues/153)) ([#160](https://github.com/GoldenTRF/FCookBook/issues/160)) ([26aecac](https://github.com/GoldenTRF/FCookBook/commit/26aecac1cb5867369ca69db648aa2c81bbd78595))
* **agents:** speed up developer agents ([#125](https://github.com/GoldenTRF/FCookBook/issues/125)) ([#126](https://github.com/GoldenTRF/FCookBook/issues/126)) ([6899964](https://github.com/GoldenTRF/FCookBook/commit/6899964cb68c4bd9eec206d2536ed35e0691e2ba))
* **agents:** speed up ui-spec-analyst Figma reads ([#152](https://github.com/GoldenTRF/FCookBook/issues/152)) ([#159](https://github.com/GoldenTRF/FCookBook/issues/159)) ([c55aa89](https://github.com/GoldenTRF/FCookBook/commit/c55aa892ae7897210b7145ba8b878c9b4c7b6760))
* **auth:** UI specs for login, registration and account status ([#181](https://github.com/GoldenTRF/FCookBook/issues/181)) ([#183](https://github.com/GoldenTRF/FCookBook/issues/183)) ([1cfd652](https://github.com/GoldenTRF/FCookBook/commit/1cfd65292afd8704d1ce312df60ca7d438f21c02))
* **groups:** UI spec for the «Группы» page ([#150](https://github.com/GoldenTRF/FCookBook/issues/150)) ([#174](https://github.com/GoldenTRF/FCookBook/issues/174)) ([416deab](https://github.com/GoldenTRF/FCookBook/commit/416deabd18fa23611cf43f3dd6ff436959e0bcce))
* **news:** add 0.5.0 notes ([#260](https://github.com/GoldenTRF/FCookBook/issues/260)) ([740c502](https://github.com/GoldenTRF/FCookBook/commit/740c5023b33ce622911fb66904b364c216b2f546))
* **recipes:** UI spec for emoji reactions ([#77](https://github.com/GoldenTRF/FCookBook/issues/77)) ([#180](https://github.com/GoldenTRF/FCookBook/issues/180)) ([d2ae237](https://github.com/GoldenTRF/FCookBook/commit/d2ae2378fda14cbe36993edaac93410cd914ce91))


### Continuous Integration

* **release:** verify each revision once to fit the Actions free tier ([#215](https://github.com/GoldenTRF/FCookBook/issues/215)) ([#216](https://github.com/GoldenTRF/FCookBook/issues/216)) ([1a81337](https://github.com/GoldenTRF/FCookBook/commit/1a81337fcbb6680b66e4f828cdb0a12cf8a54256))


### Miscellaneous Chores

* **agents:** add figma-designer agent and Figma design workflow ([#121](https://github.com/GoldenTRF/FCookBook/issues/121)) ([96af20d](https://github.com/GoldenTRF/FCookBook/commit/96af20d494b0f5c3e4ef0aee1e365ce9607de540))

## [0.4.1](https://github.com/GoldenTRF/FCookBook/compare/v0.4.0...v0.4.1) (2026-12-11)


### Bug Fixes

* **recipes:** align ingredient amount columns and narrow the remove button ([#76](https://github.com/GoldenTRF/FCookBook/issues/76), [#81](https://github.com/GoldenTRF/FCookBook/issues/81)) ([#119](https://github.com/GoldenTRF/FCookBook/issues/119)) ([fde87ae](https://github.com/GoldenTRF/FCookBook/commit/fde87aedbfd88840713690f672408cee75f4dd02))
* **recipes:** clean up recipe form and recipe page copy and styling ([#113](https://github.com/GoldenTRF/FCookBook/issues/113)) ([1d2eccc](https://github.com/GoldenTRF/FCookBook/commit/1d2eccc9f4e6918080121a219544fecde52714f4))
* **recipes:** move focus between recipe form fields on first click ([#54](https://github.com/GoldenTRF/FCookBook/issues/54)) ([#105](https://github.com/GoldenTRF/FCookBook/issues/105)) ([d0fafce](https://github.com/GoldenTRF/FCookBook/commit/d0fafce4260cd53701a7b6dfd3256e6d2c6e56dc))
* **recipes:** replace recipe categories with dish types ([#78](https://github.com/GoldenTRF/FCookBook/issues/78)) ([#118](https://github.com/GoldenTRF/FCookBook/issues/118)) ([2696705](https://github.com/GoldenTRF/FCookBook/commit/2696705c1013bfce2c445398b53422b9f108e36e))
* **recipes:** return browser Back from a recipe to its list ([#82](https://github.com/GoldenTRF/FCookBook/issues/82)) ([#117](https://github.com/GoldenTRF/FCookBook/issues/117)) ([47ebe79](https://github.com/GoldenTRF/FCookBook/commit/47ebe7902f6d6a7b74bc3445127e7ac4358adffb))
* **recipes:** show recipe counts in group selector options ([#89](https://github.com/GoldenTRF/FCookBook/issues/89)) ([#108](https://github.com/GoldenTRF/FCookBook/issues/108)) ([1f0a487](https://github.com/GoldenTRF/FCookBook/commit/1f0a487f2007950907cf2f71452b28cd8c32b904))
* **recipes:** show selected and selected-hover states of dropdown options ([#85](https://github.com/GoldenTRF/FCookBook/issues/85)) ([#114](https://github.com/GoldenTRF/FCookBook/issues/114)) ([a7fda8f](https://github.com/GoldenTRF/FCookBook/commit/a7fda8f26ea2b8f4c19deca19b297e1e6aa5cc25))
* **recipes:** skip saving an unchanged recipe edit ([#57](https://github.com/GoldenTRF/FCookBook/issues/57)) ([#107](https://github.com/GoldenTRF/FCookBook/issues/107)) ([a0a3da3](https://github.com/GoldenTRF/FCookBook/commit/a0a3da3921107de87f2393a3469be932438add1d))
* **ui:** show the focus ring only for keyboard use ([#86](https://github.com/GoldenTRF/FCookBook/issues/86)) ([#115](https://github.com/GoldenTRF/FCookBook/issues/115)) ([4b7f627](https://github.com/GoldenTRF/FCookBook/commit/4b7f6278c4157afda54243e87199c373b0d7143c))


### Documentation

* **news:** add 0.4.1 notes ([#120](https://github.com/GoldenTRF/FCookBook/issues/120)) ([1a0cefd](https://github.com/GoldenTRF/FCookBook/commit/1a0cefd61e7d712f302dc2f5b16bdda277609764))

## [0.4.0](https://github.com/GoldenTRF/FCookBook/compare/v0.3.0...v0.4.0) (2026-12-10)


### Features

* **news:** add News page with user-facing release gate ([#61](https://github.com/GoldenTRF/FCookBook/issues/61)) ([#65](https://github.com/GoldenTRF/FCookBook/issues/65)) ([833c4c7](https://github.com/GoldenTRF/FCookBook/commit/833c4c75619a9dc0d9dcee139862c163ad26ea0b))
* **news:** add update notifier ([#19](https://github.com/GoldenTRF/FCookBook/issues/19)) ([#66](https://github.com/GoldenTRF/FCookBook/issues/66)) ([c2423e8](https://github.com/GoldenTRF/FCookBook/commit/c2423e873e4d8706b2608fbaa771b53e0ab0cc63))
* **recipes:** add category filter to My Recipes and All Recipes ([#93](https://github.com/GoldenTRF/FCookBook/issues/93)) ([#96](https://github.com/GoldenTRF/FCookBook/issues/96)) ([d0ae031](https://github.com/GoldenTRF/FCookBook/commit/d0ae031d29d08f3808e30cc714a3691c23b4df4c))
* **recipes:** add context menu for recipe actions ([#69](https://github.com/GoldenTRF/FCookBook/issues/69)) ([#88](https://github.com/GoldenTRF/FCookBook/issues/88)) ([9b8dbda](https://github.com/GoldenTRF/FCookBook/commit/9b8dbdac3a962e05b53e0d6e843ce6eddac8ac33))
* **recipes:** add groups filter to My Recipes ([#91](https://github.com/GoldenTRF/FCookBook/issues/91)) ([#94](https://github.com/GoldenTRF/FCookBook/issues/94)) ([98393ff](https://github.com/GoldenTRF/FCookBook/commit/98393ffa0fec8426bbe5b37e81500cd44d79b546))
* **recipes:** add My Recipes page and open recipe creation to members ([#48](https://github.com/GoldenTRF/FCookBook/issues/48)) ([#62](https://github.com/GoldenTRF/FCookBook/issues/62)) ([f065131](https://github.com/GoldenTRF/FCookBook/commit/f0651316edfefc8cd716efb336a99f33247a07f1))
* **recipes:** add personal recipe groups ([#49](https://github.com/GoldenTRF/FCookBook/issues/49)) ([#67](https://github.com/GoldenTRF/FCookBook/issues/67)) ([cb85fda](https://github.com/GoldenTRF/FCookBook/commit/cb85fda0f53bbc093c22c84b34eb63b2349aff4c))
* **recipes:** add published and private recipes ([#75](https://github.com/GoldenTRF/FCookBook/issues/75)) ([#100](https://github.com/GoldenTRF/FCookBook/issues/100)) ([053c90c](https://github.com/GoldenTRF/FCookBook/commit/053c90cb7794623a7171455e8351939354f2152a))
* **recipes:** add recipe photos with private storage (ADR 0015) ([#99](https://github.com/GoldenTRF/FCookBook/issues/99)) ([db2bb20](https://github.com/GoldenTRF/FCookBook/commit/db2bb204a3fb19ba087e0e22e8d37202d9cea80f))
* **recipes:** markdown controls ([#60](https://github.com/GoldenTRF/FCookBook/issues/60)) ([2261a53](https://github.com/GoldenTRF/FCookBook/commit/2261a53be2be803a85d334ebfb6e9bdd8d67a85a))
* **recipes:** redesign recipe cards in shared list ([#45](https://github.com/GoldenTRF/FCookBook/issues/45)) ([a7fd42d](https://github.com/GoldenTRF/FCookBook/commit/a7fd42dee92e099b82085f4e05999342fb53f5e9))
* **recipes:** redesign recipe create and edit form ([#47](https://github.com/GoldenTRF/FCookBook/issues/47)) ([#56](https://github.com/GoldenTRF/FCookBook/issues/56)) ([ec3f4f8](https://github.com/GoldenTRF/FCookBook/commit/ec3f4f8838de31a25f5c57496fcdc77e5336ed1d))
* **recipes:** redesign recipe detail view ([#46](https://github.com/GoldenTRF/FCookBook/issues/46)) ([#52](https://github.com/GoldenTRF/FCookBook/issues/52)) ([ec5ad92](https://github.com/GoldenTRF/FCookBook/commit/ec5ad9246e4f3342d5b9e60edfcbff955e307840))
* **recipes:** show success toast after recipe save and delete ([#53](https://github.com/GoldenTRF/FCookBook/issues/53)) ([#58](https://github.com/GoldenTRF/FCookBook/issues/58)) ([2da1ad3](https://github.com/GoldenTRF/FCookBook/commit/2da1ad32c44c206e2e5f291e7c36b51d2b17a508))
* **recipes:** store ingredients per recipe ([#42](https://github.com/GoldenTRF/FCookBook/issues/42)) ([09f1173](https://github.com/GoldenTRF/FCookBook/commit/09f11734d6f017b7e74ec1fd3ef767e0e9db5264))
* **recipes:** turn recipe detail into a page ([#70](https://github.com/GoldenTRF/FCookBook/issues/70)) ([#83](https://github.com/GoldenTRF/FCookBook/issues/83)) ([35ca11f](https://github.com/GoldenTRF/FCookBook/commit/35ca11fc022dc49732c06fade925732d8a71aa70))
* **recipes:** user recipe groups and create dialog over the current page ([#102](https://github.com/GoldenTRF/FCookBook/issues/102)) ([bde4ca7](https://github.com/GoldenTRF/FCookBook/commit/bde4ca7b054d061064740ac186ed81e5a31d3e39))


### Bug Fixes

* **groups:** change default recipe groups ([#79](https://github.com/GoldenTRF/FCookBook/issues/79)) ([#90](https://github.com/GoldenTRF/FCookBook/issues/90)) ([649ca24](https://github.com/GoldenTRF/FCookBook/commit/649ca241b475cbce3a6d44325939d148650a0f8a))


### Documentation

* **agents:** add token-efficient delegation rules (ADR 0012 amendment) ([#84](https://github.com/GoldenTRF/FCookBook/issues/84)) ([60bbd06](https://github.com/GoldenTRF/FCookBook/commit/60bbd06c3969733219d1d05075e49ffea5c893a5))
* **agents:** adopt token-efficient agent workflow (ADR 0012) ([#64](https://github.com/GoldenTRF/FCookBook/issues/64)) ([dc0dabe](https://github.com/GoldenTRF/FCookBook/commit/dc0dabea8ab9addad478303c8ff73f871001846f))
* **news:** add 0.4.0 notes ([#103](https://github.com/GoldenTRF/FCookBook/issues/103)) ([0f10364](https://github.com/GoldenTRF/FCookBook/commit/0f10364ee1d0ba182cebc3b213025a96183c77be))


### Continuous Integration

* **release:** show all commit types in release notes ([#51](https://github.com/GoldenTRF/FCookBook/issues/51)) ([e5fb08e](https://github.com/GoldenTRF/FCookBook/commit/e5fb08ef4127ea381ebdc2e7e9a1abc276a935a5))


### Miscellaneous Chores

* add project agents and clean up repository ([#50](https://github.com/GoldenTRF/FCookBook/issues/50)) ([206cac4](https://github.com/GoldenTRF/FCookBook/commit/206cac43f8a94e88991934f340a9af9ede561cab))

## [0.3.0](https://github.com/GoldenTRF/FCookBook/compare/v0.2.3...v0.3.0) (2026-12-08)


### Features

* **ui:** Add My recipes page ([#36](https://github.com/GoldenTRF/FCookBook/issues/36)) ([0b82d31](https://github.com/GoldenTRF/FCookBook/commit/0b82d31ee3b03fdc3a77e06f8a07fc74f9871f18))
* **ui:** add news page ([#34](https://github.com/GoldenTRF/FCookBook/issues/34)) ([e73b991](https://github.com/GoldenTRF/FCookBook/commit/e73b9915a7ef7197960ebc417ab43b5005f70799))
* **ui:** Change account block ([#39](https://github.com/GoldenTRF/FCookBook/issues/39)) ([17fd200](https://github.com/GoldenTRF/FCookBook/commit/17fd200b317c8abead5e0fcf6f42f2c3ed3b1bfd))


### Bug Fixes

* **ui:** Change version lable for App ([#32](https://github.com/GoldenTRF/FCookBook/issues/32)) ([faad3c1](https://github.com/GoldenTRF/FCookBook/commit/faad3c158c1668de8775c4964434898ca996d3d4))
* **ui:** Disable Create Recipe page ([#40](https://github.com/GoldenTRF/FCookBook/issues/40)) ([888ac21](https://github.com/GoldenTRF/FCookBook/commit/888ac212edbb181b5b4dae653b33532f04ebbc3d))

## [0.2.3](https://github.com/GoldenTRF/FCookBook/compare/v0.2.2...v0.2.3) (2026-12-08)


### Bug Fixes

* **db:** describe recipe creator reference ([#30](https://github.com/GoldenTRF/FCookBook/issues/30)) ([28f0c33](https://github.com/GoldenTRF/FCookBook/commit/28f0c33af463bb834d02830cf7ea613f3d35c3e9))

## [0.2.2](https://github.com/GoldenTRF/FCookBook/compare/v0.2.1...v0.2.2) (2026-12-07)


### Bug Fixes

* **ci:** use a valid Node action pin for staging ([#26](https://github.com/GoldenTRF/FCookBook/issues/26)) ([074c318](https://github.com/GoldenTRF/FCookBook/commit/074c31801d7aa551de69b02225f60c0c57695084))

## [0.2.1](https://github.com/GoldenTRF/FCookBook/compare/v0.2.0...v0.2.1) (2026-12-04)


### Bug Fixes

* **ingredients:** defer persistence and add catalog administration ([#22](https://github.com/GoldenTRF/FCookBook/issues/22)) ([3d33ef1](https://github.com/GoldenTRF/FCookBook/commit/3d33ef16f2d1ed984c2a2c9fe04cfb1946b1c491))

## [0.2.0](https://github.com/GoldenTRF/FCookBook/compare/v0.1.1...v0.2.0) (2026-12-04)


### Features

* **admin:** add user management dashboard ([#14](https://github.com/GoldenTRF/FCookBook/issues/14)) ([c39c1ab](https://github.com/GoldenTRF/FCookBook/commit/c39c1ab419ec83c621a89a92fea0df503a100ba6))
* **recipes:** add recipe creation and management ([#15](https://github.com/GoldenTRF/FCookBook/issues/15)) ([4264937](https://github.com/GoldenTRF/FCookBook/commit/426493758ad39f66389b4530faabec4e0a0233e1))
* **ui:** display application build version ([#12](https://github.com/GoldenTRF/FCookBook/issues/12)) ([e0e9aca](https://github.com/GoldenTRF/FCookBook/commit/e0e9aca776db92342ef6b1a5f11cf60b299a1c87))


### Bug Fixes

* **ci:** wait for release assets after deployment ([#7](https://github.com/GoldenTRF/FCookBook/issues/7)) ([a262deb](https://github.com/GoldenTRF/FCookBook/commit/a262deb0265fef3bbefdbfe46c35638ce3d430d5))

## [0.1.1](https://github.com/GoldenTRF/FCookBook/compare/v0.1.0...v0.1.1) (2026-12-04)


### Bug Fixes

* **ci:** grant release publisher PR label permissions ([#5](https://github.com/GoldenTRF/FCookBook/issues/5)) ([46eee55](https://github.com/GoldenTRF/FCookBook/commit/46eee5542dc3ae2ea5788fac7b389717b9708151))
* **ci:** identify failed release API requests ([#4](https://github.com/GoldenTRF/FCookBook/issues/4)) ([e0d6f63](https://github.com/GoldenTRF/FCookBook/commit/e0d6f63b43935143c899ccd305c2366672f5a9f0))
* **ci:** recover release publication with empty PR associations ([#3](https://github.com/GoldenTRF/FCookBook/issues/3)) ([8f04608](https://github.com/GoldenTRF/FCookBook/commit/8f046080b38b8e38a6589dba410a8f959c64d077))

## 0.1.0 (2026-12-04)


### Features

* establish application foundation and release delivery ([#1](https://github.com/GoldenTRF/FCookBook/issues/1)) ([cf275cc](https://github.com/GoldenTRF/FCookBook/commit/cf275cc370e3dedc0a0a7090c8c7368d5ef44280))

# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]
### Changed
- Code follows the FDND conventions: tabs, single quotes, no semicolons and template literals, enforced by Prettier and ESLint.
- The globe starts no higher than 420px on short screens, so it stays below the title.
- The country tooltip on the globe is one rounded box.

### Removed
- Country borders on the globe and outlines around panels.

### Fixed
- The globe stays still for 5 seconds after you let go, also while hovering over countries.
- The globe could be pulled up over the title when the browser scrolled its clipping box.

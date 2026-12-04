# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]
### Changed
- The favicon is the site logo (green circle with a globe) instead of the Lovable heart, with an icon for the iOS home screen.
- Code follows the FDND conventions: tabs, single quotes, no semicolons and template literals, enforced by Prettier and ESLint.
- The globe starts no higher than 420px on short screens, so it stays below the title.
- The country tooltip on the globe is one rounded box.

### Removed
- The hover tilt on the 'How it works' cards on the home page.
- Country borders on the globe and outlines around panels.

### Fixed
- The globe uses far less CPU: only crossed-off countries are drawn as shapes (hover finds the country from the pointer position instead), hovering no longer rebuilds the globe's layers, and country labels use fewer triangles.
- The globe stays still for 5 seconds after you let go, also while hovering over countries.
- The globe could be pulled up over the title when the browser scrolled its clipping box.

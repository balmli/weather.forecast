# Weather Forecast

Weather Forecast from MET Norway.

### Installation

- Install the Weather device. The default location will be Homey’s location.
- Go to the device settings to select the forecast period (now, +1 hour, +2 hours, etc.).
- Locationforecast values update hourly. MET supplies one-hour values only for its short-range forecast; use “Rain next 30 minutes” for five-minute Nowcast updates where radar coverage is available.
- If necessary, the location can be changed by adjusting the longitude and latitude. The altitude is set automatically but can be adjusted to provide more accurate temperature readings.

### Data source and license

Weather data is provided by MET Norway and is used under the [CC BY 4.0 license](https://creativecommons.org/licenses/by/4.0/). See the [MET Norway Licensing and Data Policy](https://docs.api.met.no/doc/License) for details.

The source data is parsed, selected and presented for use in Homey. This independently developed app is not created or endorsed by Yr, NRK or MET Norway.

### Release notes

See [CHANGELOG.md](CHANGELOG.md).

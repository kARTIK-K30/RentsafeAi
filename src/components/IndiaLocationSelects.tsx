import { useEffect, useState } from 'react';
import {
  findStateForCity,
  getCitiesForState,
  INDIA_STATES,
  INDIA_STATES_AND_CITIES,
} from '../data/indiaLocations';

const OTHER_CITY_OPTION = '__OTHER_CITY__';

interface IndiaLocationSelectsProps {
  stateValue: string;
  cityValue: string;
  onStateChange: (nextState: string) => void;
  onCityChange: (nextCity: string) => void;
  stateRequired?: boolean;
  cityRequired?: boolean;
  stateError?: string;
  cityError?: string;
  stateFirst?: boolean;
}

export function IndiaLocationSelects({
  stateValue,
  cityValue,
  onStateChange,
  onCityChange,
  stateRequired = false,
  cityRequired = true,
  stateError,
  cityError,
  stateFirst = true,
}: IndiaLocationSelectsProps) {
  const stateCities = stateValue ? getCitiesForState(stateValue) : [];
  const allCities = INDIA_STATES_AND_CITIES.flatMap((s) => s.cities);
  const availableCities = stateValue ? stateCities : allCities;

  const isKnownCity =
    cityValue.trim() !== '' &&
    availableCities.some((c) => c.toLowerCase() === cityValue.trim().toLowerCase());

  const [customCityMode, setCustomCityMode] = useState(
    Boolean(cityValue.trim() && !isKnownCity)
  );

  useEffect(() => {
    if (cityValue.trim() && !availableCities.some((c) => c.toLowerCase() === cityValue.trim().toLowerCase())) {
      setCustomCityMode(true);
    } else if (isKnownCity) {
      setCustomCityMode(false);
    }
  }, [cityValue, availableCities, isKnownCity]);

  const handleStateSelect = (nextState: string) => {
    onStateChange(nextState);
    if (!nextState) {
      setCustomCityMode(false);
      return;
    }
    const nextCities = getCitiesForState(nextState);
    if (nextCities.length === 1) {
      onCityChange(nextCities[0]);
      setCustomCityMode(false);
    } else if (
      cityValue &&
      !nextCities.some((c) => c.toLowerCase() === cityValue.trim().toLowerCase())
    ) {
      onCityChange('');
      setCustomCityMode(false);
    }
  };

  const handleCitySelect = (selected: string) => {
    if (selected === OTHER_CITY_OPTION) {
      setCustomCityMode(true);
      onCityChange('');
      return;
    }
    setCustomCityMode(false);
    onCityChange(selected);
    if (!stateValue && selected) {
      const matchedState = findStateForCity(selected);
      if (matchedState) {
        onStateChange(matchedState);
      }
    }
  };

  const selectCityValue = customCityMode
    ? OTHER_CITY_OPTION
    : isKnownCity
      ? availableCities.find((c) => c.toLowerCase() === cityValue.trim().toLowerCase()) || ''
      : '';

  const stateControl = (
    <div>
      <label className="block text-xs font-medium text-slate-700 mb-1">
        State / UT (India){stateRequired ? ' *' : ''}
      </label>
      <select
        value={stateValue}
        onChange={(e) => handleStateSelect(e.target.value)}
        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
      >
        <option value="">Select State / UT</option>
        {INDIA_STATES.map((st) => (
          <option key={st} value={st}>
            {st}
          </option>
        ))}
      </select>
      {stateError && <p className="mt-1 text-xs text-red-600">{stateError}</p>}
    </div>
  );

  const cityControl = (
    <div>
      <label className="block text-xs font-medium text-slate-700 mb-1">
        City{cityRequired ? ' *' : ''}
      </label>
      <select
        value={selectCityValue}
        onChange={(e) => handleCitySelect(e.target.value)}
        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
      >
        <option value="">
          {stateValue ? `Select city in ${stateValue}` : 'Select Indian city'}
        </option>
        {stateValue
          ? stateCities.map((ct) => (
              <option key={ct} value={ct}>
                {ct}
              </option>
            ))
          : INDIA_STATES_AND_CITIES.map((group) => (
              <optgroup key={group.state} label={group.state}>
                {group.cities.map((ct) => (
                  <option key={`${group.state}_${ct}`} value={ct}>
                    {ct}
                  </option>
                ))}
              </optgroup>
            ))}
        <option value={OTHER_CITY_OPTION}>Other city / town (Enter manually)</option>
      </select>

      {customCityMode && (
        <input
          type="text"
          value={cityValue}
          onChange={(e) => onCityChange(e.target.value)}
          placeholder="Enter city or town name"
          className="mt-2 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
      )}
      {cityError && <p className="mt-1 text-xs text-red-600">{cityError}</p>}
    </div>
  );

  return (
    <>
      {stateFirst ? (
        <>
          {stateControl}
          {cityControl}
        </>
      ) : (
        <>
          {cityControl}
          {stateControl}
        </>
      )}
    </>
  );
}

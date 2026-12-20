  const EMERGENCY_NUMBERS = {
    PH: { number: "911", label: "Philippines emergency hotline" },
    US: { number: "911", label: "Emergency (United States)" },
    CA: { number: "911", label: "Emergency (Canada)" },
    GB: { number: "999", label: "Emergency (United Kingdom)" },
    AU: { number: "000", label: "Emergency (Australia)" },
    NZ: { number: "111", label: "Emergency (New Zealand)" },
    // Europe
    AT: { number: "112", label: "Emergency (Austria)" },
    BE: { number: "112", label: "Emergency (Belgium)" },
    BG: { number: "112", label: "Emergency (Bulgaria)" },
    HR: { number: "112", label: "Emergency (Croatia)" },
    CY: { number: "112", label: "Emergency (Cyprus)" },
    CZ: { number: "112", label: "Emergency (Czechia)" },
    DK: { number: "112", label: "Emergency (Denmark)" },
    EE: { number: "112", label: "Emergency (Estonia)" },
    FI: { number: "112", label: "Emergency (Finland)" },
    FR: { number: "112", label: "Emergency (France)" },
    DE: { number: "112", label: "Emergency (Germany)" },
    GR: { number: "112", label: "Emergency (Greece)" },
    HU: { number: "112", label: "Emergency (Hungary)" },
    IS: { number: "112", label: "Emergency (Iceland)" },
    IE: { number: "112", label: "Emergency (Ireland)" },
    IT: { number: "112", label: "Emergency (Italy)" },
    LV: { number: "112", label: "Emergency (Latvia)" },
    LI: { number: "112", label: "Emergency (Liechtenstein)" },
    LT: { number: "112", label: "Emergency (Lithuania)" },
    LU: { number: "112", label: "Emergency (Luxembourg)" },
    MT: { number: "112", label: "Emergency (Malta)" },
    MD: { number: "112", label: "Emergency (Moldova)" },
    ME: { number: "112", label: "Emergency (Montenegro)" },
    NL: { number: "112", label: "Emergency (Netherlands)" },
    MK: { number: "112", label: "Emergency (North Macedonia)" },
    NO: { number: "112", label: "Emergency (Norway, police)" },
    PL: { number: "112", label: "Emergency (Poland)" },
    PT: { number: "112", label: "Emergency (Portugal)" },
    RO: { number: "112", label: "Emergency (Romania)" },
    RU: { number: "112", label: "Emergency (Russia)" },
    RS: { number: "112", label: "Emergency (Serbia)" },
    SK: { number: "112", label: "Emergency (Slovakia)" },
    SI: { number: "112", label: "Emergency (Slovenia)" },
    ES: { number: "112", label: "Emergency (Spain)" },
    SE: { number: "112", label: "Emergency (Sweden)" },
    CH: { number: "112", label: "Emergency (Switzerland)" },
    UA: { number: "112", label: "Emergency (Ukraine)" },
    BY: { number: "102", label: "Emergency (Belarus, police)" },
    // Asia and the Pacific
    IN: { number: "112", label: "Emergency (India)" },
    ID: { number: "112", label: "Emergency (Indonesia)" },
    MY: { number: "999", label: "Emergency (Malaysia)" },
    SG: { number: "999", label: "Emergency (Singapore, police)" },
    TH: { number: "191", label: "Emergency (Thailand, police)" },
    VN: { number: "113", label: "Emergency (Vietnam, police)" },
    JP: { number: "119", label: "Emergency (Japan, fire and ambulance)" },
    KR: { number: "112", label: "Emergency (South Korea, police)" },
    CN: { number: "110", label: "Emergency (China, police)" },
    HK: { number: "999", label: "Emergency (Hong Kong)" },
    MO: { number: "999", label: "Emergency (Macau)" },
    TW: { number: "112", label: "Emergency (Taiwan)" },
    MN: { number: "105", label: "Emergency (Mongolia)" },
    KZ: { number: "112", label: "Emergency (Kazakhstan)" },
    GE: { number: "112", label: "Emergency (Georgia)" },
    AM: { number: "112", label: "Emergency (Armenia)" },
    AZ: { number: "112", label: "Emergency (Azerbaijan)" },
    PK: { number: "1122", label: "Emergency (Pakistan, ambulance)" },
    BD: { number: "999", label: "Emergency (Bangladesh)" },
    LK: { number: "119", label: "Emergency (Sri Lanka, police)" },
    NP: { number: "100", label: "Emergency (Nepal, police)" },
    MV: { number: "119", label: "Emergency (Maldives, police)" },
    BT: { number: "112", label: "Emergency (Bhutan, ambulance)" },
    BN: { number: "993", label: "Emergency (Brunei, police)" },
    KH: { number: "117", label: "Emergency (Cambodia, police)" },
    LA: { number: "191", label: "Emergency (Laos, police)" },
    MM: { number: "199", label: "Emergency (Myanmar, police)" },
    // Middle East
    TR: { number: "112", label: "Emergency (Turkey)" },
    AE: { number: "112", label: "Emergency (United Arab Emirates)" },
    SA: { number: "911", label: "Emergency (Saudi Arabia)" },
    QA: { number: "999", label: "Emergency (Qatar)" },
    KW: { number: "112", label: "Emergency (Kuwait)" },
    BH: { number: "999", label: "Emergency (Bahrain)" },
    OM: { number: "9999", label: "Emergency (Oman)" },
    JO: { number: "911", label: "Emergency (Jordan)" },
    LB: { number: "112", label: "Emergency (Lebanon, police)" },
    IL: { number: "100", label: "Emergency (Israel, police)" },
    IR: { number: "110", label: "Emergency (Iran, police)" },
    // Americas
    MX: { number: "911", label: "Emergency (Mexico)" },
    GT: { number: "110", label: "Emergency (Guatemala, police)" },
    BZ: { number: "911", label: "Emergency (Belize)" },
    CR: { number: "911", label: "Emergency (Costa Rica)" },
    SV: { number: "911", label: "Emergency (El Salvador, police)" },
    HN: { number: "911", label: "Emergency (Honduras)" },
    PA: { number: "911", label: "Emergency (Panama)" },
    DO: { number: "911", label: "Emergency (Dominican Republic)" },
    PR: { number: "911", label: "Emergency (Puerto Rico)" },
    JM: { number: "119", label: "Emergency (Jamaica, police)" },
    TT: { number: "999", label: "Emergency (Trinidad and Tobago, police)" },
    GY: { number: "999", label: "Emergency (Guyana)" },
    CO: { number: "123", label: "Emergency (Colombia)" },
    VE: { number: "911", label: "Emergency (Venezuela)" },
    EC: { number: "911", label: "Emergency (Ecuador)" },
    PE: { number: "105", label: "Emergency (Peru, police)" },
    BO: { number: "911", label: "Emergency (Bolivia)" },
    BR: { number: "190", label: "Emergency (Brazil, police)" },
    PY: { number: "911", label: "Emergency (Paraguay)" },
    UY: { number: "911", label: "Emergency (Uruguay)" },
    AR: { number: "911", label: "Emergency (Argentina, police)" },
    CL: { number: "133", label: "Emergency (Chile, police)" },
    // Africa
    ZA: { number: "112", label: "Emergency (South Africa)" },
    EG: { number: "122", label: "Emergency (Egypt, police)" },
    NG: { number: "112", label: "Emergency (Nigeria)" },
    KE: { number: "999", label: "Emergency (Kenya)" },
    TZ: { number: "112", label: "Emergency (Tanzania, police)" },
    UG: { number: "112", label: "Emergency (Uganda, police and fire)" },
    GH: { number: "112", label: "Emergency (Ghana)" },
    RW: { number: "112", label: "Emergency (Rwanda, police and fire)" },
    DEFAULT: { number: "112", label: "Common emergency number" },
  };

  function guessCountry(lat, lng) {
    // Rough Philippines bounds, used when the address lookup is offline.
    if (lat >= 4 && lat <= 22 && lng >= 116 && lng <= 127) return "PH";
    return null;
  }

  function emergencyFor(code) {
    return EMERGENCY_NUMBERS[String(code || "").toUpperCase()] || EMERGENCY_NUMBERS.DEFAULT;
  }

function guessCountry(lat, lng) {
  if (lat >= 4 && lat <= 22 && lng >= 116 && lng <= 127) return "PH";
  return null;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { EMERGENCY_NUMBERS, emergencyFor };
} else {
  window.EMERGENCY_NUMBERS = EMERGENCY_NUMBERS;
  window.emergencyFor = emergencyFor;
}

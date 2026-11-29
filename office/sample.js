/* Church & Trellis – the owner's dashboard: MADE-UP sample data (no real church, city or number). It stands in until the office
 * robot (roadmap tasks 060–067) sends each church's counts; swap it in office/office-page.js (OfficeData.load). The repository is
 * public, so real figures never go in this file. Same shape as docs/CREATOR-DASHBOARD.md. */
var OfficeSample = {
  churches: [
    {"church": "Sample church 01", "city": "Durban", "country": "South Africa", "setup_status": "live", "plan": "paying", "billing": "monthly", "monthly_zar": 50, "members_total": 299, "members_on_app": 51, "days_since_active": 5, "version": "0.121.0", "prayer_card_current": "yes", "holiday_months": 0, "age_months": 2},
    {"church": "Sample church 02", "city": "Kampala", "country": "Uganda", "setup_status": "live", "plan": "payment_holiday", "billing": "monthly", "monthly_zar": 0, "members_total": 490, "members_on_app": 309, "days_since_active": 5, "version": "0.121.0", "prayer_card_current": "no", "holiday_months": 4, "age_months": 8},
    {"church": "Sample church 03", "city": "Nairobi", "country": "Kenya", "setup_status": "live", "plan": "paying", "billing": "monthly", "monthly_zar": 25, "members_total": 64, "members_on_app": 45, "days_since_active": 3, "version": "0.121.0", "prayer_card_current": "yes", "holiday_months": 0, "age_months": 7},
    {"church": "Sample church 04", "city": "Nairobi", "country": "Kenya", "setup_status": "live", "plan": "payment_holiday", "billing": "monthly", "monthly_zar": 0, "members_total": 142, "members_on_app": 95, "days_since_active": 5, "version": "0.120.0", "prayer_card_current": "no", "holiday_months": 2, "age_months": 8},
    {"church": "Sample church 05", "city": "Cape Town", "country": "South Africa", "setup_status": "setting_up", "plan": "none", "billing": null, "monthly_zar": 0, "members_total": 0, "members_on_app": 0, "days_since_active": null, "version": null, "prayer_card_current": "yes", "holiday_months": 0, "age_months": 1},
    {"church": "Sample church 06", "city": "Gqeberha", "country": "South Africa", "setup_status": "stalled", "plan": "none", "billing": null, "monthly_zar": 0, "members_total": 0, "members_on_app": 0, "days_since_active": null, "version": null, "prayer_card_current": "yes", "holiday_months": 0, "age_months": 1},
    {"church": "Sample church 07", "city": "Abuja", "country": "Nigeria", "setup_status": "live", "plan": "payment_holiday", "billing": "monthly", "monthly_zar": 0, "members_total": 280, "members_on_app": 146, "days_since_active": 3, "version": "0.114.0", "prayer_card_current": "yes", "holiday_months": 5, "age_months": 6},
    {"church": "Sample church 08", "city": "Durban", "country": "South Africa", "setup_status": "live", "plan": "paying", "billing": "monthly", "monthly_zar": 50, "members_total": 232, "members_on_app": 66, "days_since_active": 1, "version": "0.118.0", "prayer_card_current": "no", "holiday_months": 0, "age_months": 2},
    {"church": "Sample church 09", "city": "Pune", "country": "India", "setup_status": "stalled", "plan": "none", "billing": null, "monthly_zar": 0, "members_total": 0, "members_on_app": 0, "days_since_active": null, "version": null, "prayer_card_current": "yes", "holiday_months": 0, "age_months": 1},
    {"church": "Sample church 10", "city": "Pietermaritzburg", "country": "South Africa", "setup_status": "live", "plan": "praying", "billing": "monthly", "monthly_zar": 0, "members_total": 310, "members_on_app": 267, "days_since_active": 0, "version": "0.114.0", "prayer_card_current": "yes", "holiday_months": 0, "age_months": 10},
    {"church": "Sample church 11", "city": "Harare", "country": "Zimbabwe", "setup_status": "live", "plan": "paying", "billing": "annual", "monthly_zar": 20.83, "members_total": 226, "members_on_app": 203, "days_since_active": 34, "version": "0.120.0", "prayer_card_current": "yes", "holiday_months": 0, "age_months": 12},
    {"church": "Sample church 12", "city": "Harare", "country": "Zimbabwe", "setup_status": "live", "plan": "trial", "billing": "monthly", "monthly_zar": 0, "members_total": 260, "members_on_app": 54, "days_since_active": 3, "version": "0.120.0", "prayer_card_current": "yes", "holiday_months": 0, "age_months": 1},
    {"church": "Sample church 13", "city": "Lagos", "country": "Nigeria", "setup_status": "live", "plan": "praying", "billing": "monthly", "monthly_zar": 0, "members_total": 50, "members_on_app": 39, "days_since_active": 1, "version": "0.121.0", "prayer_card_current": "yes", "holiday_months": 0, "age_months": 9},
    {"church": "Sample church 14", "city": "Manila", "country": "Philippines", "setup_status": "live", "plan": "paying", "billing": "annual", "monthly_zar": 25, "members_total": 76, "members_on_app": 42, "days_since_active": 4, "version": "0.120.0", "prayer_card_current": "yes", "holiday_months": 0, "age_months": 6},
    {"church": "Sample church 15", "city": "Leeds", "country": "United Kingdom", "setup_status": "live", "plan": "praying", "billing": "monthly", "monthly_zar": 0, "members_total": 170, "members_on_app": 63, "days_since_active": 5, "version": "0.120.0", "prayer_card_current": "yes", "holiday_months": 0, "age_months": 4},
    {"church": "Sample church 16", "city": "Bulawayo", "country": "Zimbabwe", "setup_status": "live", "plan": "paying", "billing": "monthly", "monthly_zar": 25, "members_total": 192, "members_on_app": 172, "days_since_active": 2, "version": "0.121.0", "prayer_card_current": "yes", "holiday_months": 0, "age_months": 10},
    {"church": "Sample church 17", "city": "Lusaka", "country": "Zambia", "setup_status": "setting_up", "plan": "none", "billing": null, "monthly_zar": 0, "members_total": 0, "members_on_app": 0, "days_since_active": null, "version": null, "prayer_card_current": "yes", "holiday_months": 0, "age_months": 2},
    {"church": "Sample church 18", "city": "Kampala", "country": "Uganda", "setup_status": "live", "plan": "paying", "billing": "monthly", "monthly_zar": 20, "members_total": 114, "members_on_app": 21, "days_since_active": 34, "version": "0.121.0", "prayer_card_current": "yes", "holiday_months": 0, "age_months": 1},
    {"church": "Sample church 19", "city": "Lusaka", "country": "Zambia", "setup_status": "live", "plan": "paying", "billing": "monthly", "monthly_zar": 25, "members_total": 65, "members_on_app": 55, "days_since_active": 0, "version": "0.121.0", "prayer_card_current": "yes", "holiday_months": 0, "age_months": 10},
    {"church": "Sample church 20", "city": "Johannesburg", "country": "South Africa", "setup_status": "live", "plan": "paying", "billing": "monthly", "monthly_zar": 50, "members_total": 105, "members_on_app": 25, "days_since_active": 5, "version": "0.114.0", "prayer_card_current": "yes", "holiday_months": 0, "age_months": 2},
    {"church": "Sample church 21", "city": "Nakuru", "country": "Kenya", "setup_status": "live", "plan": "paying", "billing": "monthly", "monthly_zar": 25, "members_total": 355, "members_on_app": 190, "days_since_active": 3, "version": "0.120.0", "prayer_card_current": "yes", "holiday_months": 0, "age_months": 6},
    {"church": "Sample church 22", "city": "Cape Town", "country": "South Africa", "setup_status": "stalled", "plan": "none", "billing": null, "monthly_zar": 0, "members_total": 0, "members_on_app": 0, "days_since_active": null, "version": null, "prayer_card_current": "yes", "holiday_months": 0, "age_months": 2},
    {"church": "Sample church 23", "city": "Johannesburg", "country": "South Africa", "setup_status": "live", "plan": "paying", "billing": "monthly", "monthly_zar": 50, "members_total": 253, "members_on_app": 45, "days_since_active": 41, "version": "0.118.0", "prayer_card_current": "yes", "holiday_months": 0, "age_months": 1},
    {"church": "Sample church 24", "city": "Lilongwe", "country": "Malawi", "setup_status": "live", "plan": "paying", "billing": "monthly", "monthly_zar": 15, "members_total": 192, "members_on_app": 129, "days_since_active": 2, "version": "0.120.0", "prayer_card_current": "no", "holiday_months": 0, "age_months": 6},
    {"church": "Sample church 25", "city": "Abuja", "country": "Nigeria", "setup_status": "live", "plan": "praying", "billing": "monthly", "monthly_zar": 0, "members_total": 129, "members_on_app": 115, "days_since_active": 3, "version": "0.121.0", "prayer_card_current": "yes", "holiday_months": 0, "age_months": 10},
    {"church": "Sample church 26", "city": "Pietermaritzburg", "country": "South Africa", "setup_status": "live", "plan": "paying", "billing": "monthly", "monthly_zar": 50, "members_total": 67, "members_on_app": 17, "days_since_active": 3, "version": "0.118.0", "prayer_card_current": "yes", "holiday_months": 0, "age_months": 2},
    {"church": "Sample church 27", "city": "Nairobi", "country": "Kenya", "setup_status": "setting_up", "plan": "none", "billing": null, "monthly_zar": 0, "members_total": 0, "members_on_app": 0, "days_since_active": null, "version": null, "prayer_card_current": "yes", "holiday_months": 0, "age_months": 1},
    {"church": "Sample church 28", "city": "Kampala", "country": "Uganda", "setup_status": "live", "plan": "paying", "billing": "monthly", "monthly_zar": 20, "members_total": 52, "members_on_app": 43, "days_since_active": 4, "version": "0.118.0", "prayer_card_current": "yes", "holiday_months": 0, "age_months": 9},
    {"church": "Sample church 29", "city": "Lilongwe", "country": "Malawi", "setup_status": "live", "plan": "praying", "billing": "monthly", "monthly_zar": 0, "members_total": 156, "members_on_app": 92, "days_since_active": 3, "version": "0.121.0", "prayer_card_current": "yes", "holiday_months": 0, "age_months": 7},
    {"church": "Sample church 30", "city": "Curitiba", "country": "Brazil", "setup_status": "live", "plan": "paying", "billing": "annual", "monthly_zar": 29.17, "members_total": 124, "members_on_app": 47, "days_since_active": 2, "version": "0.121.0", "prayer_card_current": "yes", "holiday_months": 0, "age_months": 5}
  ],
  monthly: [
    {"month": "M1", "churches_live": 1, "paying": 1, "members_on_app": 17, "income_zar": 21},
    {"month": "M2", "churches_live": 1, "paying": 1, "members_on_app": 34, "income_zar": 21},
    {"month": "M3", "churches_live": 5, "paying": 3, "members_on_app": 113, "income_zar": 71},
    {"month": "M4", "churches_live": 7, "paying": 4, "members_on_app": 198, "income_zar": 91},
    {"month": "M5", "churches_live": 9, "paying": 4, "members_on_app": 337, "income_zar": 91},
    {"month": "M6", "churches_live": 11, "paying": 5, "members_on_app": 493, "income_zar": 116},
    {"month": "M7", "churches_live": 15, "paying": 8, "members_on_app": 736, "income_zar": 181},
    {"month": "M8", "churches_live": 16, "paying": 9, "members_on_app": 984, "income_zar": 210},
    {"month": "M9", "churches_live": 17, "paying": 9, "members_on_app": 1251, "income_zar": 210},
    {"month": "M10", "churches_live": 17, "paying": 9, "members_on_app": 1519, "income_zar": 210},
    {"month": "M11", "churches_live": 21, "paying": 13, "members_on_app": 1866, "income_zar": 410},
    {"month": "M12", "churches_live": 24, "paying": 15, "members_on_app": 2331, "income_zar": 480}
  ],
  modules: [
    {"module": "People and households", "churches_enabled": 24, "churches_used_7d": 22},
    {"module": "Rosters", "churches_enabled": 21, "churches_used_7d": 18},
    {"module": "Care Groups", "churches_enabled": 19, "churches_used_7d": 14},
    {"module": "Midweek Groups", "churches_enabled": 17, "churches_used_7d": 13},
    {"module": "Messages", "churches_enabled": 23, "churches_used_7d": 21},
    {"module": "Events and sign-ups", "churches_enabled": 15, "churches_used_7d": 9},
    {"module": "Community board", "churches_enabled": 12, "churches_used_7d": 6},
    {"module": "Marketplace", "churches_enabled": 8, "churches_used_7d": 3},
    {"module": "Library", "churches_enabled": 10, "churches_used_7d": 4},
    {"module": "Archives", "churches_enabled": 9, "churches_used_7d": 5},
    {"module": "Staff leave", "churches_enabled": 11, "churches_used_7d": 7},
    {"module": "Pray for the nations", "churches_enabled": 14, "churches_used_7d": 10},
    {"module": "Help and Ask", "churches_enabled": 22, "churches_used_7d": 12}
  ]
};
if (typeof module !== 'undefined' && module.exports) { module.exports = OfficeSample; }

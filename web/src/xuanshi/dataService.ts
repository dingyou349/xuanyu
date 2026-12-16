/**
 * 中国玄学史 (XuanShi) 统一数据服务门面
 * 保留全部既有类型、数据加载器与多驱动引擎导出，确保向后完全兼容。
 */

export * from "./xuanshiTypes";
export {
  FALLBACK_CORE,
  clearSearchHistory,
  formatCount,
  getAllCelestial,
  getAllEvents,
  getAllFigures,
  getBookmarks,
  getCoreBundle,
  getFigureDetail,
  getSearchHistory,
  isBookmarked,
  isXuanshiFallbackActive,
  pushSearchHistory,
  removeBookmark,
  resetXuanshiFallbackCache,
  saveBookmark,
  searchHistoryFacetHint,
} from "./xuanshiCoreLoader";
export {
  DYNASTY_CAPITALS,
  FALLBACK_FACETS,
  classifyPeriodToMacro,
  convertCelestialToProfile,
  convertEventToProfile,
  getCapitalForYear,
  getCelestialSummaryData,
  getDecadeOmensData,
  getFacetsData,
  getMapData,
  getPersonsGraph,
  getTimelineData,
  getTimelineDrilldown,
  mapPeriodKeys,
} from "./xuanshiGeoAndTimeline";
export {
  fetchCelestial,
  fetchCelestialEvent,
  fetchCelestialTerms,
  fetchDaily,
  fetchDecadeOmens,
  fetchDynasties,
  fetchEvent,
  fetchEvents,
  fetchEventsMeta,
  fetchFacets,
  fetchFigure,
  fetchFigures,
  fetchMap,
  fetchMicrochronology,
  fetchStories,
  fetchStory,
  fetchSummary,
  fetchTechniques,
  fetchTimeline,
  postXuanShi,
} from "./xuanshiBackendEngine";

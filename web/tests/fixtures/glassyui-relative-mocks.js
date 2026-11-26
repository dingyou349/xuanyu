// Isolated test data: browser fixtures must not read or modify a user's archive.
export const archiveRepository = {
  listLocal: async () => [],
  getLocal: async () => undefined,
};
export const getStoredProfiles = () => [{
  id: "fixture-person", name: "测试案主", date: "1991-02-03", time: "06:30:00",
  zone: "+08:00", latitude: 30, longitude: 120, gender: "female", cityName: "测试城市",
}];

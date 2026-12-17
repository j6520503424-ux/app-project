// app.json 그대로 쓰되, PC 웹판을 matgim.app/owner 아래에 올릴 때만 웹 주소 앞부분(baseUrl)을 붙인다.
// scripts/build-site.sh 가 EXPO_WEB_BASE_URL=/owner 로 부른다. 폰 앱 빌드(EAS)에는 영향이 없다.
module.exports = ({ config }) =>
  process.env.EXPO_WEB_BASE_URL ? { ...config, experiments: { ...config.experiments, baseUrl: process.env.EXPO_WEB_BASE_URL } } : config;

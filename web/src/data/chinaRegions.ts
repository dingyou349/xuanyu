/**
 * Comprehensive China Regions & Major Global Cities Database
 * Provides 3-tier cascade: Province -> City -> District with accurate coordinates (lng, lat) and timezone.
 */

export interface DistrictItem {
  name: string;
  lng: number;
  lat: number;
}

export interface CityItem {
  name: string;
  lng: number;
  lat: number;
  districts?: DistrictItem[];
}

export interface ProvinceItem {
  name: string;
  lng: number;
  lat: number;
  cities: CityItem[];
}

export interface GlobalCityItem {
  name: string;
  country: string;
  lng: number;
  lat: number;
  zone: string;
}

export const CHINA_PROVINCES: ProvinceItem[] = [
  {
    name: "北京",
    lng: 116.4074,
    lat: 39.9042,
    cities: [
      {
        name: "北京",
        lng: 116.4074,
        lat: 39.9042,
        districts: [
          { name: "东城区", lng: 116.4163, lat: 39.9283 },
          { name: "西城区", lng: 116.3658, lat: 39.9123 },
          { name: "朝阳区", lng: 116.4977, lat: 39.9493 },
          { name: "海淀区", lng: 116.2981, lat: 39.9593 },
          { name: "丰台区", lng: 116.2863, lat: 39.8585 },
          { name: "石景山区", lng: 116.2229, lat: 39.9056 },
          { name: "通州区", lng: 116.6571, lat: 39.9097 },
          { name: "昌平区", lng: 116.2312, lat: 40.2207 },
          { name: "大兴区", lng: 116.3414, lat: 39.7267 },
          { name: "顺义区", lng: 116.6542, lat: 40.1302 },
          { name: "房山区", lng: 116.1432, lat: 39.7479 },
          { name: "门头沟区", lng: 116.1014, lat: 39.9404 },
          { name: "平谷区", lng: 117.1213, lat: 40.1406 },
          { name: "怀柔区", lng: 116.6317, lat: 40.3160 },
          { name: "密云区", lng: 116.8431, lat: 40.3762 },
          { name: "延庆区", lng: 115.9749, lat: 40.4567 },
        ],
      },
    ],
  },
  {
    name: "天津",
    lng: 117.2008,
    lat: 39.084,
    cities: [
      {
        name: "天津",
        lng: 117.2008,
        lat: 39.084,
        districts: [
          { name: "和平区", lng: 117.2146, lat: 39.1172 },
          { name: "河东区", lng: 117.2255, lat: 39.1231 },
          { name: "河西区", lng: 117.2234, lat: 39.1096 },
          { name: "南开区", lng: 117.1506, lat: 39.1382 },
          { name: "河北区", lng: 117.1963, lat: 39.1482 },
          { name: "红桥区", lng: 117.1527, lat: 39.1672 },
          { name: "滨海新区", lng: 117.7016, lat: 39.0267 },
          { name: "东丽区", lng: 117.3143, lat: 39.0865 },
          { name: "西青区", lng: 117.0093, lat: 39.1412 },
          { name: "津南区", lng: 117.3853, lat: 38.9914 },
          { name: "北辰区", lng: 117.1323, lat: 39.2215 },
          { name: "武清区", lng: 117.0444, lat: 39.3841 },
        ],
      },
    ],
  },
  {
    name: "河北",
    lng: 114.53,
    lat: 38.037,
    cities: [
      {
        name: "石家庄",
        lng: 114.5149,
        lat: 38.0428,
        districts: [
          { name: "长安区", lng: 114.539, lat: 38.036 },
          { name: "桥西区", lng: 114.465, lat: 38.005 },
          { name: "新华区", lng: 114.475, lat: 38.067 },
          { name: "裕华区", lng: 114.531, lat: 37.995 },
          { name: "藁城区", lng: 114.847, lat: 38.022 },
        ],
      },
      {
        name: "唐山",
        lng: 118.1802,
        lat: 39.6309,
        districts: [
          { name: "路南区", lng: 118.184, lat: 39.626 },
          { name: "路北区", lng: 118.201, lat: 39.651 },
          { name: "开平区", lng: 118.262, lat: 39.671 },
          { name: "丰南区", lng: 118.113, lat: 39.566 },
        ],
      },
      {
        name: "秦皇岛",
        lng: 119.6005,
        lat: 39.9354,
        districts: [
          { name: "海港区", lng: 119.610, lat: 39.935 },
          { name: "山海关区", lng: 119.776, lat: 40.001 },
          { name: "北戴河区", lng: 119.484, lat: 39.824 },
        ],
      },
      {
        name: "邯郸",
        lng: 114.4687,
        lat: 36.6056,
        districts: [
          { name: "丛台区", lng: 114.493, lat: 36.609 },
          { name: "邯山区", lng: 114.484, lat: 36.599 },
          { name: "复兴区", lng: 114.459, lat: 36.609 },
        ],
      },
      {
        name: "保定",
        lng: 115.4648,
        lat: 38.8739,
        districts: [
          { name: "竞秀区", lng: 115.465, lat: 38.874 },
          { name: "莲池区", lng: 115.483, lat: 38.857 },
          { name: "满城区", lng: 115.323, lat: 38.949 },
        ],
      },
      {
        name: "张家口",
        lng: 114.8863,
        lat: 40.8119,
        districts: [
          { name: "桥东区", lng: 114.894, lat: 40.789 },
          { name: "桥西区", lng: 114.870, lat: 40.819 },
        ],
      },
      {
        name: "承德",
        lng: 117.9638,
        lat: 40.9529,
        districts: [
          { name: "双桥区", lng: 117.944, lat: 40.974 },
          { name: "双滦区", lng: 117.785, lat: 40.954 },
        ],
      },
      {
        name: "廊坊",
        lng: 116.6838,
        lat: 39.538,
        districts: [
          { name: "安次区", lng: 116.696, lat: 39.519 },
          { name: "广阳区", lng: 116.711, lat: 39.523 },
        ],
      },
      {
        name: "沧州",
        lng: 116.8388,
        lat: 38.3045,
        districts: [
          { name: "新华区", lng: 116.866, lat: 38.314 },
          { name: "运河区", lng: 116.857, lat: 38.313 },
        ],
      },
      {
        name: "衡水",
        lng: 115.6702,
        lat: 37.7389,
        districts: [
          { name: "桃城区", lng: 115.675, lat: 37.735 },
          { name: "冀州区", lng: 115.579, lat: 37.567 },
        ],
      },
      {
        name: "邢台",
        lng: 114.5048,
        lat: 37.0706,
        districts: [
          { name: "信都区", lng: 114.484, lat: 37.067 },
          { name: "襄都区", lng: 114.514, lat: 37.068 },
        ],
      },
    ],
  },
  {
    name: "上海",
    lng: 121.4737,
    lat: 31.2304,
    cities: [
      {
        name: "上海",
        lng: 121.4737,
        lat: 31.2304,
        districts: [
          { name: "黄浦区", lng: 121.4844, lat: 31.2317 },
          { name: "徐汇区", lng: 121.4368, lat: 31.1883 },
          { name: "长宁区", lng: 121.4246, lat: 31.2204 },
          { name: "静安区", lng: 121.4482, lat: 31.229 },
          { name: "普陀区", lng: 121.3972, lat: 31.2494 },
          { name: "虹口区", lng: 121.5052, lat: 31.2646 },
          { name: "杨浦区", lng: 121.526, lat: 31.2595 },
          { name: "闵行区", lng: 121.3817, lat: 31.1128 },
          { name: "宝山区", lng: 121.4899, lat: 31.4045 },
          { name: "嘉定区", lng: 121.2655, lat: 31.3747 },
          { name: "浦东新区", lng: 121.5447, lat: 31.2215 },
          { name: "金山区", lng: 121.3416, lat: 30.7416 },
          { name: "松江区", lng: 121.2285, lat: 31.0322 },
          { name: "青浦区", lng: 121.1242, lat: 31.1497 },
          { name: "奉贤区", lng: 121.4741, lat: 30.9179 },
          { name: "崇明区", lng: 121.3975, lat: 31.6227 },
        ],
      },
    ],
  },
  {
    name: "广东",
    lng: 113.2644,
    lat: 23.1291,
    cities: [
      {
        name: "广州",
        lng: 113.2644,
        lat: 23.1291,
        districts: [
          { name: "越秀区", lng: 113.2668, lat: 23.1288 },
          { name: "海珠区", lng: 113.2621, lat: 23.1031 },
          { name: "荔湾区", lng: 113.2442, lat: 23.1259 },
          { name: "天河区", lng: 113.3611, lat: 23.1247 },
          { name: "白云区", lng: 113.2731, lat: 23.1579 },
          { name: "黄埔区", lng: 113.4589, lat: 23.1064 },
          { name: "番禺区", lng: 113.3839, lat: 22.9379 },
          { name: "花都区", lng: 113.2203, lat: 23.4036 },
          { name: "南沙区", lng: 113.5244, lat: 22.8015 },
          { name: "增城区", lng: 113.8108, lat: 23.2905 },
          { name: "从化区", lng: 113.5874, lat: 23.5453 },
        ],
      },
      {
        name: "深圳",
        lng: 114.0579,
        lat: 22.5431,
        districts: [
          { name: "福田区", lng: 114.0557, lat: 22.5224 },
          { name: "罗湖区", lng: 114.1312, lat: 22.5484 },
          { name: "南山区", lng: 113.9304, lat: 22.5332 },
          { name: "宝安区", lng: 113.8831, lat: 22.5537 },
          { name: "龙岗区", lng: 114.2477, lat: 22.7199 },
          { name: "盐田区", lng: 114.2373, lat: 22.5578 },
          { name: "龙华区", lng: 114.0298, lat: 22.6897 },
          { name: "坪山区", lng: 114.3463, lat: 22.7005 },
          { name: "光明区", lng: 113.9368, lat: 22.7479 },
        ],
      },
      {
        name: "珠海",
        lng: 113.5767,
        lat: 22.2707,
        districts: [
          { name: "香洲区", lng: 113.5436, lat: 22.2665 },
          { name: "斗门区", lng: 113.2965, lat: 22.2089 },
          { name: "金湾区", lng: 113.3636, lat: 22.0438 },
        ],
      },
      {
        name: "佛山",
        lng: 113.1214,
        lat: 23.0215,
        districts: [
          { name: "禅城区", lng: 113.1227, lat: 23.0093 },
          { name: "南海区", lng: 113.1429, lat: 23.0288 },
          { name: "顺德区", lng: 113.2939, lat: 22.8045 },
          { name: "三水区", lng: 112.8967, lat: 23.1556 },
          { name: "高明区", lng: 112.8925, lat: 22.9002 },
        ],
      },
      {
        name: "东莞",
        lng: 113.7518,
        lat: 23.0207,
        districts: [
          { name: "莞城区", lng: 113.7511, lat: 23.0475 },
          { name: "南城街道", lng: 113.7381, lat: 23.0145 },
          { name: "东城街道", lng: 113.7801, lat: 23.0292 },
          { name: "松山湖", lng: 113.8824, lat: 22.9113 },
        ],
      },
      {
        name: "中山",
        lng: 113.3928,
        lat: 22.5176,
        districts: [
          { name: "石岐街道", lng: 113.3833, lat: 22.5262 },
          { name: "东区街道", lng: 113.4045, lat: 22.5143 },
          { name: "小榄镇", lng: 113.2427, lat: 22.6685 },
        ],
      },
      { name: "汕头", lng: 116.682, lat: 23.354 },
      { name: "惠州", lng: 114.4162, lat: 23.1118 },
      { name: "江门", lng: 113.0815, lat: 22.5787 },
      { name: "湛江", lng: 110.3594, lat: 21.2707 },
    ],
  },
  {
    name: "浙江",
    lng: 120.1536,
    lat: 30.2875,
    cities: [
      {
        name: "杭州",
        lng: 120.1536,
        lat: 30.2875,
        districts: [
          { name: "上城区", lng: 120.1693, lat: 30.2425 },
          { name: "拱墅区", lng: 120.1421, lat: 30.3172 },
          { name: "西湖区", lng: 120.1302, lat: 30.2594 },
          { name: "滨江区", lng: 120.2119, lat: 30.2084 },
          { name: "萧山区", lng: 120.2646, lat: 30.1851 },
          { name: "余杭区", lng: 120.0006, lat: 30.2797 },
          { name: "临平区", lng: 120.2974, lat: 30.4187 },
          { name: "钱塘区", lng: 120.5186, lat: 30.3188 },
        ],
      },
      {
        name: "宁波",
        lng: 121.5498,
        lat: 29.8683,
        districts: [
          { name: "海曙区", lng: 121.551, lat: 29.859 },
          { name: "江北区", lng: 121.556, lat: 29.887 },
          { name: "鄞州区", lng: 121.547, lat: 29.816 },
        ],
      },
      {
        name: "温州",
        lng: 120.6994,
        lat: 27.9943,
        districts: [
          { name: "鹿城区", lng: 120.655, lat: 28.016 },
          { name: "龙湾区", lng: 120.781, lat: 27.954 },
          { name: "瓯海区", lng: 120.638, lat: 28.007 },
        ],
      },
      { name: "嘉兴", lng: 120.7555, lat: 30.7461 },
      { name: "湖州", lng: 120.0868, lat: 30.8943 },
      { name: "绍兴", lng: 120.5802, lat: 30.0303 },
      { name: "金华", lng: 119.6474, lat: 29.0791 },
      { name: "衢州", lng: 118.8726, lat: 28.9358 },
      {
        name: "舟山",
        lng: 122.2072,
        lat: 29.9853,
        districts: [
          { name: "定海区", lng: 122.1068, lat: 30.0199 },
          { name: "普陀区", lng: 122.3028, lat: 29.9492 },
          { name: "岱山县", lng: 122.2045, lat: 30.2452 },
          { name: "嵊泗县", lng: 122.4514, lat: 30.7272 },
        ],
      },
      {
        name: "台州",
        lng: 121.4286,
        lat: 28.6614,
        districts: [
          { name: "椒江区", lng: 121.4439, lat: 28.673 },
          { name: "黄岩区", lng: 121.2589, lat: 28.6508 },
          { name: "路桥区", lng: 121.3738, lat: 28.5801 },
          { name: "临海市", lng: 121.1287, lat: 28.8569 },
          { name: "温岭市", lng: 121.3662, lat: 28.3712 },
          { name: "玉环市", lng: 121.2324, lat: 28.1364 },
          { name: "天台县", lng: 121.0084, lat: 29.1451 },
          { name: "仙居县", lng: 120.7287, lat: 28.8467 },
          { name: "三门县", lng: 121.3934, lat: 29.1051 },
        ],
      },
      { name: "丽水", lng: 119.9228, lat: 28.4676 },
    ],
  },
  {
    name: "江苏",
    lng: 118.7969,
    lat: 32.0603,
    cities: [
      {
        name: "南京",
        lng: 118.7969,
        lat: 32.0603,
        districts: [
          { name: "玄武区", lng: 118.7978, lat: 32.0486 },
          { name: "秦淮区", lng: 118.7982, lat: 32.0152 },
          { name: "建邺区", lng: 118.7327, lat: 32.0045 },
          { name: "鼓楼区", lng: 118.7697, lat: 32.0663 },
          { name: "浦口区", lng: 118.628, lat: 32.0588 },
          { name: "栖霞区", lng: 118.8806, lat: 32.0954 },
          { name: "雨花台区", lng: 118.7799, lat: 31.992 },
          { name: "江宁区", lng: 118.8399, lat: 31.9526 },
        ],
      },
      {
        name: "苏州",
        lng: 120.5853,
        lat: 31.299,
        districts: [
          { name: "姑苏区", lng: 120.6196, lat: 31.2994 },
          { name: "虎丘区", lng: 120.5735, lat: 31.2953 },
          { name: "吴中区", lng: 120.6321, lat: 31.2623 },
          { name: "相城区", lng: 120.6424, lat: 31.3689 },
          { name: "吴江区", lng: 120.6402, lat: 31.1585 },
          { name: "工业园区", lng: 120.6722, lat: 31.3175 },
        ],
      },
      {
        name: "无锡",
        lng: 120.3119,
        lat: 31.4912,
        districts: [
          { name: "梁溪区", lng: 120.308, lat: 31.576 },
          { name: "滨湖区", lng: 120.295, lat: 31.528 },
          { name: "惠山区", lng: 120.298, lat: 31.681 },
        ],
      },
      { name: "常州", lng: 119.9741, lat: 31.8112 },
      { name: "南通", lng: 120.8943, lat: 31.9802 },
      { name: "扬州", lng: 119.4129, lat: 32.3942 },
      { name: "镇江", lng: 119.4258, lat: 32.1878 },
      { name: "泰州", lng: 119.9229, lat: 32.4555 },
      { name: "徐州", lng: 117.2841, lat: 34.2058 },
      { name: "连云港", lng: 119.2216, lat: 34.5967 },
      { name: "淮安", lng: 119.0153, lat: 33.6104 },
      { name: "盐城", lng: 120.1636, lat: 33.3474 },
      { name: "宿迁", lng: 118.2752, lat: 33.963 },
    ],
  },
  {
    name: "四川",
    lng: 104.0665,
    lat: 30.5723,
    cities: [
      {
        name: "成都",
        lng: 104.0665,
        lat: 30.5723,
        districts: [
          { name: "锦江区", lng: 104.0835, lat: 30.6561 },
          { name: "青羊区", lng: 104.0624, lat: 30.6738 },
          { name: "金牛区", lng: 104.0515, lat: 30.6913 },
          { name: "武侯区", lng: 104.0433, lat: 30.6423 },
          { name: "成华区", lng: 104.1019, lat: 30.6599 },
          { name: "高新区", lng: 104.0664, lat: 30.5901 },
          { name: "天府新区", lng: 104.0754, lat: 30.4004 },
          { name: "双流区", lng: 103.9237, lat: 30.5744 },
          { name: "温江区", lng: 103.8368, lat: 30.6978 },
          { name: "郫都区", lng: 103.8872, lat: 30.8105 },
        ],
      },
      { name: "绵阳", lng: 104.6791, lat: 31.4675 },
      { name: "德阳", lng: 104.3986, lat: 31.128 },
      { name: "宜宾", lng: 104.6432, lat: 28.7518 },
      { name: "南充", lng: 106.1107, lat: 30.8378 },
      { name: "泸州", lng: 105.4423, lat: 28.8718 },
      { name: "乐山", lng: 103.7656, lat: 29.5521 },
    ],
  },
  {
    name: "重庆",
    lng: 106.5516,
    lat: 29.563,
    cities: [
      {
        name: "重庆",
        lng: 106.5516,
        lat: 29.563,
        districts: [
          { name: "渝中区", lng: 106.569, lat: 29.5528 },
          { name: "江北区", lng: 106.5744, lat: 29.6066 },
          { name: "南岸区", lng: 106.5635, lat: 29.5246 },
          { name: "九龙坡区", lng: 106.5109, lat: 29.5019 },
          { name: "沙坪坝区", lng: 106.4571, lat: 29.5411 },
          { name: "大渡口区", lng: 106.4826, lat: 29.4845 },
          { name: "渝北区", lng: 106.6307, lat: 29.7183 },
          { name: "巴南区", lng: 106.5404, lat: 29.4024 },
          { name: "北碚区", lng: 106.3961, lat: 29.8055 },
        ],
      },
    ],
  },
  {
    name: "山东",
    lng: 117.0208,
    lat: 36.6683,
    cities: [
      {
        name: "济南",
        lng: 117.0208,
        lat: 36.6683,
        districts: [
          { name: "历下区", lng: 117.0766, lat: 36.6666 },
          { name: "市中区", lng: 116.9974, lat: 36.651 },
          { name: "槐荫区", lng: 116.9008, lat: 36.6577 },
          { name: "天桥区", lng: 116.9882, lat: 36.6781 },
          { name: "历城区", lng: 117.0652, lat: 36.6901 },
        ],
      },
      {
        name: "青岛",
        lng: 120.3826,
        lat: 36.0671,
        districts: [
          { name: "市南区", lng: 120.3877, lat: 36.0671 },
          { name: "市北区", lng: 120.3747, lat: 36.0873 },
          { name: "崂山区", lng: 120.4691, lat: 36.1072 },
          { name: "李沧区", lng: 120.4328, lat: 36.1472 },
          { name: "城阳区", lng: 120.3963, lat: 36.3073 },
          { name: "西海岸新区", lng: 120.1977, lat: 35.9606 },
        ],
      },
      { name: "烟台", lng: 121.4479, lat: 37.4638 },
      { name: "潍坊", lng: 119.1618, lat: 36.7068 },
      { name: "淄博", lng: 118.0549, lat: 36.8135 },
      { name: "威海", lng: 122.1204, lat: 37.5131 },
    ],
  },
  {
    name: "湖北",
    lng: 114.3419,
    lat: 30.5465,
    cities: [
      {
        name: "武汉",
        lng: 114.3419,
        lat: 30.5465,
        districts: [
          { name: "江岸区", lng: 114.3079, lat: 30.598 },
          { name: "江汉区", lng: 114.2709, lat: 30.6014 },
          { name: "硚口区", lng: 114.2647, lat: 30.5707 },
          { name: "汉阳区", lng: 114.2658, lat: 30.5492 },
          { name: "武昌区", lng: 114.3162, lat: 30.5539 },
          { name: "青山区", lng: 114.3853, lat: 30.6366 },
          { name: "洪山区", lng: 114.3438, lat: 30.4999 },
          { name: "东湖高新区", lng: 114.4308, lat: 30.4996 },
        ],
      },
      { name: "宜昌", lng: 111.2865, lat: 30.6919 },
      { name: "襄阳", lng: 112.1224, lat: 32.0087 },
      { name: "荆州", lng: 112.2419, lat: 30.3326 },
    ],
  },
  {
    name: "湖南",
    lng: 112.9388,
    lat: 28.2282,
    cities: [
      {
        name: "长沙",
        lng: 112.9388,
        lat: 28.2282,
        districts: [
          { name: "芙蓉区", lng: 113.0317, lat: 28.1844 },
          { name: "天心区", lng: 112.9899, lat: 28.1127 },
          { name: "岳麓区", lng: 112.9313, lat: 28.2351 },
          { name: "开福区", lng: 112.9863, lat: 28.2559 },
          { name: "雨花区", lng: 113.0378, lat: 28.1354 },
          { name: "望城区", lng: 112.8196, lat: 28.3718 },
        ],
      },
      { name: "株洲", lng: 113.134, lat: 27.8274 },
      { name: "湘潭", lng: 112.9441, lat: 27.8297 },
      { name: "衡阳", lng: 112.5719, lat: 26.8933 },
      { name: "岳阳", lng: 113.1289, lat: 29.3562 },
    ],
  },
  {
    name: "陕西",
    lng: 108.9398,
    lat: 34.3416,
    cities: [
      {
        name: "西安",
        lng: 108.9398,
        lat: 34.3416,
        districts: [
          { name: "新城区", lng: 108.9613, lat: 34.2668 },
          { name: "碑林区", lng: 108.9343, lat: 34.2305 },
          { name: "莲湖区", lng: 108.9401, lat: 34.267 },
          { name: "雁塔区", lng: 108.947, lat: 34.2225 },
          { name: "未央区", lng: 108.9465, lat: 34.2929 },
          { name: "灞桥区", lng: 109.0645, lat: 34.2727 },
          { name: "长安区", lng: 108.9459, lat: 34.1556 },
        ],
      },
      { name: "宝鸡", lng: 107.2375, lat: 34.3621 },
      { name: "咸阳", lng: 108.7051, lat: 34.3334 },
      { name: "延安", lng: 109.4897, lat: 36.5854 },
    ],
  },
  {
    name: "河南",
    lng: 113.6253,
    lat: 34.7466,
    cities: [
      {
        name: "郑州",
        lng: 113.6253,
        lat: 34.7466,
        districts: [
          { name: "中原区", lng: 113.606, lat: 34.755 },
          { name: "二七区", lng: 113.639, lat: 34.724 },
          { name: "金水区", lng: 113.662, lat: 34.801 },
          { name: "郑东新区", lng: 113.738, lat: 34.768 },
        ],
      },
      { name: "洛阳", lng: 112.4539, lat: 34.6197 },
      { name: "开封", lng: 114.3076, lat: 34.7973 },
    ],
  },
  {
    name: "福建",
    lng: 119.2965,
    lat: 26.0745,
    cities: [
      {
        name: "福州",
        lng: 119.2965,
        lat: 26.0745,
        districts: [
          { name: "鼓楼区", lng: 119.301, lat: 26.082 },
          { name: "台江区", lng: 119.309, lat: 26.058 },
          { name: "仓山区", lng: 119.321, lat: 26.039 },
        ],
      },
      {
        name: "厦门",
        lng: 118.0894,
        lat: 24.4798,
        districts: [
          { name: "思明区", lng: 118.082, lat: 24.445 },
          { name: "湖里区", lng: 118.146, lat: 24.513 },
          { name: "集美区", lng: 118.097, lat: 24.576 },
        ],
      },
      { name: "泉州", lng: 118.6757, lat: 24.8741 },
    ],
  },
  {
    name: "安徽",
    lng: 117.283,
    lat: 31.8612,
    cities: [
      {
        name: "合肥",
        lng: 117.283,
        lat: 31.8612,
        districts: [
          { name: "瑶海区", lng: 117.309, lat: 31.858 },
          { name: "庐阳区", lng: 117.265, lat: 31.879 },
          { name: "蜀山区", lng: 117.261, lat: 31.851 },
          { name: "包河区", lng: 117.310, lat: 31.795 },
        ],
      },
      { name: "芜湖", lng: 118.3765, lat: 31.3263 },
      { name: "黄山", lng: 118.3173, lat: 29.7092 },
    ],
  },
  {
    name: "辽宁",
    lng: 123.4315,
    lat: 41.8057,
    cities: [
      {
        name: "沈阳",
        lng: 123.4315,
        lat: 41.8057,
        districts: [
          { name: "和平区", lng: 123.424, lat: 41.786 },
          { name: "沈河区", lng: 123.458, lat: 41.796 },
          { name: "皇姑区", lng: 123.425, lat: 41.821 },
          { name: "铁西区", lng: 123.362, lat: 41.802 },
        ],
      },
      {
        name: "大连",
        lng: 121.6147,
        lat: 38.914,
        districts: [
          { name: "中山区", lng: 121.644, lat: 38.918 },
          { name: "西岗区", lng: 121.612, lat: 38.914 },
          { name: "沙河口区", lng: 121.584, lat: 38.905 },
        ],
      },
    ],
  },
  {
    name: "吉林",
    lng: 125.3235,
    lat: 43.8962,
    cities: [
      { name: "长春", lng: 125.3235, lat: 43.8962 },
      { name: "吉林市", lng: 126.5496, lat: 43.8379 },
    ],
  },
  {
    name: "黑龙江",
    lng: 126.6617,
    lat: 45.7423,
    cities: [
      { name: "哈尔滨", lng: 126.6617, lat: 45.7423 },
      { name: "齐齐哈尔", lng: 123.9579, lat: 47.342 },
    ],
  },
  {
    name: "云南",
    lng: 102.7123,
    lat: 25.0406,
    cities: [
      { name: "昆明", lng: 102.7123, lat: 25.0406 },
      { name: "大理", lng: 100.2299, lat: 25.5916 },
      { name: "丽江", lng: 100.233, lat: 26.8721 },
    ],
  },
  {
    name: "贵州",
    lng: 106.7135,
    lat: 26.5783,
    cities: [
      { name: "贵阳", lng: 106.7135, lat: 26.5783 },
      { name: "遵义", lng: 106.9272, lat: 27.7254 },
    ],
  },
  {
    name: "广西",
    lng: 108.3275,
    lat: 22.8155,
    cities: [
      { name: "南宁", lng: 108.3275, lat: 22.8155 },
      { name: "桂林", lng: 110.2991, lat: 25.2742 },
      { name: "柳州", lng: 109.416, lat: 24.3146 },
    ],
  },
  {
    name: "江西",
    lng: 115.8921,
    lat: 28.6765,
    cities: [
      { name: "南昌", lng: 115.8921, lat: 28.6765 },
      { name: "九江", lng: 115.9928, lat: 29.712 },
      { name: "赣州", lng: 114.9403, lat: 25.8509 },
    ],
  },
  {
    name: "山西",
    lng: 112.5489,
    lat: 37.8706,
    cities: [
      { name: "太原", lng: 112.5489, lat: 37.8706 },
      { name: "大同", lng: 113.2952, lat: 40.0903 },
    ],
  },
  {
    name: "内蒙古",
    lng: 111.7519,
    lat: 40.8415,
    cities: [
      { name: "呼和浩特", lng: 111.7519, lat: 40.8415 },
      { name: "包头", lng: 109.8404, lat: 40.6582 },
    ],
  },
  {
    name: "海南",
    lng: 110.3312,
    lat: 20.0319,
    cities: [
      { name: "海口", lng: 110.3312, lat: 20.0319 },
      { name: "三亚", lng: 109.5083, lat: 18.2479 },
    ],
  },
  {
    name: "甘肃",
    lng: 103.8236,
    lat: 36.058,
    cities: [
      { name: "兰州", lng: 103.8236, lat: 36.058 },
      { name: "敦煌", lng: 94.662, lat: 40.1421 },
    ],
  },
  {
    name: "青海",
    lng: 101.7789,
    lat: 36.6232,
    cities: [{ name: "西宁", lng: 101.7789, lat: 36.6232 }],
  },
  {
    name: "宁夏",
    lng: 106.2781,
    lat: 38.4664,
    cities: [{ name: "银川", lng: 106.2781, lat: 38.4664 }],
  },
  {
    name: "新疆",
    lng: 87.6177,
    lat: 43.7928,
    cities: [
      { name: "乌鲁木齐", lng: 87.6177, lat: 43.7928 },
      { name: "喀什", lng: 75.9898, lat: 39.4704 },
    ],
  },
  {
    name: "西藏",
    lng: 91.1322,
    lat: 29.6604,
    cities: [{ name: "拉萨", lng: 91.1322, lat: 29.6604 }],
  },
  {
    name: "香港",
    lng: 114.1655,
    lat: 22.2753,
    cities: [
      {
        name: "香港",
        lng: 114.1655,
        lat: 22.2753,
        districts: [
          { name: "中西区", lng: 114.154, lat: 22.282 },
          { name: "湾仔区", lng: 114.173, lat: 22.279 },
          { name: "油尖旺区", lng: 114.172, lat: 22.312 },
          { name: "九龙城区", lng: 114.188, lat: 22.328 },
          { name: "沙田区", lng: 114.187, lat: 22.383 },
        ],
      },
    ],
  },
  {
    name: "澳门",
    lng: 113.5439,
    lat: 22.1987,
    cities: [
      {
        name: "澳门",
        lng: 113.5439,
        lat: 22.1987,
        districts: [
          { name: "花地玛堂区", lng: 113.551, lat: 22.211 },
          { name: "大堂区", lng: 113.542, lat: 22.193 },
          { name: "氹仔", lng: 113.558, lat: 22.158 },
        ],
      },
    ],
  },
  {
    name: "台湾",
    lng: 121.5091,
    lat: 25.0443,
    cities: [
      {
        name: "台北",
        lng: 121.5654,
        lat: 25.033,
        districts: [
          { name: "中正区", lng: 121.519, lat: 25.032 },
          { name: "大安区", lng: 121.543, lat: 25.026 },
          { name: "信义区", lng: 121.567, lat: 25.033 },
        ],
      },
      { name: "新北", lng: 121.4728, lat: 25.0118 },
      { name: "高雄", lng: 120.312, lat: 22.6273 },
      { name: "台中", lng: 120.6736, lat: 24.1477 },
      { name: "台南", lng: 120.2083, lat: 22.9997 },
    ],
  },
];

export const OVERSEAS_CITIES: GlobalCityItem[] = [
  { name: "东京 (Tokyo)", country: "日本", lng: 139.6917, lat: 35.6895, zone: "+09:00" },
  { name: "首尔 (Seoul)", country: "韩国", lng: 126.978, lat: 37.5665, zone: "+09:00" },
  { name: "新加坡 (Singapore)", country: "新加坡", lng: 103.8519, lat: 1.2902, zone: "+08:00" },
  { name: "曼谷 (Bangkok)", country: "泰国", lng: 100.5018, lat: 13.7563, zone: "+07:00" },
  { name: "吉隆坡 (Kuala Lumpur)", country: "马来西亚", lng: 101.6869, lat: 3.139, zone: "+08:00" },
  { name: "伦敦 (London)", country: "英国", lng: -0.1278, lat: 51.5074, zone: "+00:00" },
  { name: "巴黎 (Paris)", country: "法国", lng: 2.3522, lat: 48.8566, zone: "+01:00" },
  { name: "柏林 (Berlin)", country: "德国", lng: 13.405, lat: 52.52, zone: "+01:00" },
  { name: "罗马 (Rome)", country: "意大利", lng: 12.4964, lat: 41.9028, zone: "+01:00" },
  { name: "纽约 (New York)", country: "美国", lng: -74.006, lat: 40.7128, zone: "-05:00" },
  { name: "旧金山 (San Francisco)", country: "美国", lng: -122.4194, lat: 37.7749, zone: "-08:00" },
  { name: "洛杉矶 (Los Angeles)", country: "美国", lng: -118.2437, lat: 34.0522, zone: "-08:00" },
  { name: "西雅图 (Seattle)", country: "美国", lng: -122.3321, lat: 47.6062, zone: "-08:00" },
  { name: "芝加哥 (Chicago)", country: "美国", lng: -87.6298, lat: 41.8781, zone: "-06:00" },
  { name: "温哥华 (Vancouver)", country: "加拿大", lng: -123.1207, lat: 49.2827, zone: "-08:00" },
  { name: "多伦多 (Toronto)", country: "加拿大", lng: -79.3832, lat: 43.6532, zone: "-05:00" },
  { name: "悉尼 (Sydney)", country: "澳大利亚", lng: 151.2093, lat: -33.8688, zone: "+10:00" },
  { name: "墨尔本 (Melbourne)", country: "澳大利亚", lng: 144.9631, lat: -37.8136, zone: "+10:00" },
  { name: "奥克兰 (Auckland)", country: "新西兰", lng: 174.7633, lat: -36.8485, zone: "+12:00" },
  { name: "迪拜 (Dubai)", country: "阿联酋", lng: 55.2708, lat: 25.2048, zone: "+04:00" },
];

export interface RegionSearchResult {
  title: string;
  subtitle: string;
  province?: string;
  city?: string;
  district?: string;
  lng: number;
  lat: number;
  zone: string;
}

/**
 * Searches domestic regions and global cities
 */
export function searchRegions(keyword: string): RegionSearchResult[] {
  const query = keyword.trim().toLowerCase();
  if (!query) return [];

  const results: RegionSearchResult[] = [];

  // 1. Search overseas cities
  for (const c of OVERSEAS_CITIES) {
    if (c.name.toLowerCase().includes(query) || c.country.toLowerCase().includes(query)) {
      results.push({
        title: c.name,
        subtitle: `${c.country} · 时区 ${c.zone}`,
        city: c.name.split(" ")[0],
        lng: c.lng,
        lat: c.lat,
        zone: c.zone,
      });
    }
  }

  // 2. Search China provinces, cities, and districts
  for (const p of CHINA_PROVINCES) {
    const pMatch = p.name.includes(query);
    for (const c of p.cities) {
      const cMatch = c.name.includes(query);
      if (c.districts && c.districts.length > 0) {
        for (const d of c.districts) {
          if (d.name.includes(query) || cMatch || pMatch) {
            results.push({
              title: `${p.name} ${c.name} ${d.name}`,
              subtitle: `经度 ${d.lng.toFixed(2)}° · 纬度 ${d.lat.toFixed(2)}° (UTC+08:00)`,
              province: p.name,
              city: c.name,
              district: d.name,
              lng: d.lng,
              lat: d.lat,
              zone: "+08:00",
            });
            if (results.length >= 25) return results;
          }
        }
      } else {
        if (cMatch || pMatch) {
          results.push({
            title: `${p.name} ${c.name}`,
            subtitle: `经度 ${c.lng.toFixed(2)}° · 纬度 ${c.lat.toFixed(2)}° (UTC+08:00)`,
            province: p.name,
            city: c.name,
            lng: c.lng,
            lat: c.lat,
            zone: "+08:00",
          });
          if (results.length >= 25) return results;
        }
      }
    }
  }

  return results.slice(0, 25);
}

/**
 * Checks whether a given Gregorian date falls within China's historical Daylight Saving Time (DST)
 * 1986: 1986-05-04 ~ 1986-09-14
 * 1987: 1987-04-12 ~ 1987-09-13
 * 1988: 1988-04-17 ~ 1988-09-11
 * 1989: 1989-04-16 ~ 1989-09-17
 * 1990: 1990-04-15 ~ 1990-09-16
 * 1991: 1991-04-14 ~ 1991-09-15
 */
export function isChinaHistoricalDST(dateStr: string): boolean {
  if (!dateStr) return false;
  const dstIntervals = [
    ["1986-05-04", "1986-09-14"],
    ["1987-04-12", "1987-09-13"],
    ["1988-04-17", "1988-09-11"],
    ["1989-04-16", "1989-09-17"],
    ["1990-04-15", "1990-09-16"],
    ["1991-04-14", "1991-09-15"],
  ];
  return dstIntervals.some(([start, end]) => dateStr >= start && dateStr <= end);
}

/**
 * 根据经纬度查找最接近的中国行政区划名称
 */
export function findRegionByCoords(
  lng: number,
  lat: number,
): { province: string; city: string; district?: string; title: string } | null {
  if (typeof lng !== "number" || typeof lat !== "number" || isNaN(lng) || isNaN(lat)) {
    return null;
  }
  let closest: { dist: number; province: string; city: string; district?: string; title: string } | null = null;
  for (const p of CHINA_PROVINCES) {
    for (const c of p.cities) {
      const dCity = Math.hypot(c.lng - lng, c.lat - lat);
      if (dCity < 0.28 && (!closest || dCity < closest.dist)) {
        closest = { dist: dCity, province: p.name, city: c.name, title: c.name };
      }
      if (c.districts) {
        for (const d of c.districts) {
          const dDist = Math.hypot(d.lng - lng, d.lat - lat);
          if (dDist < 0.18 && (!closest || dDist < closest.dist)) {
            closest = {
              dist: dDist,
              province: p.name,
              city: c.name,
              district: d.name,
              title: `${c.name} ${d.name}`,
            };
          }
        }
      }
    }
  }
  return closest
    ? {
        province: closest.province,
        city: closest.city,
        district: closest.district,
        title: closest.title,
      }
    : null;
}

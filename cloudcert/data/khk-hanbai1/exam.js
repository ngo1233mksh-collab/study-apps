// 高圧ガス販売主任者（第一種販売）の試験の情報。
// 出典：高圧ガス保安協会（KHK）令和8年度 受験案内、公表された令和8年度の試験問題（テーマ分けの参考）。
const EXAM_KHK_HANBAI1 = {
  "id": "khk-hanbai1",
  "name": "高圧ガス販売主任者（第一種販売）",
  "minutes": 150, "total": 40, "scored": 40, "pass": 60,
  "passNote": "法令・保安管理技術の各科目とも満点の60%程度で合格",
  "labels": { "domain": "科目", "task": "テーマ", "named": true },
  "guideUrl": "https://www.khk.or.jp/qualification/national_qualification/examination/examination_about.html",
  "checked": "2026-12-02",
  "domains": [
    { "n": 1, "name": "法令", "weight": 50, "tasks": [
      { "id": "L1", "name": "法の目的・定義・保安物件" },
      { "id": "L2", "name": "販売の届出・販売業者・販売主任者" },
      { "id": "L3", "name": "貯蔵" },
      { "id": "L4", "name": "移動" },
      { "id": "L5", "name": "消費" },
      { "id": "L6", "name": "廃棄" },
      { "id": "L7", "name": "容器・附属品" },
      { "id": "L8", "name": "販売の方法・消費者への周知" },
      { "id": "L9", "name": "危険時の措置・保安教育・帳簿・災害の届出" } ] },
    { "n": 2, "name": "保安管理技術", "weight": 50, "tasks": [
      { "id": "T1", "name": "単位・物質・状態変化" },
      { "id": "T2", "name": "気体の計算" },
      { "id": "T3", "name": "液化ガス" },
      { "id": "T4", "name": "燃焼と爆発" },
      { "id": "T5", "name": "材料・容器" },
      { "id": "T6", "name": "バルブ・調整器・計測器" },
      { "id": "T7", "name": "消費・移動・取扱い" },
      { "id": "T8", "name": "ガスの性質" } ] }
  ]
};

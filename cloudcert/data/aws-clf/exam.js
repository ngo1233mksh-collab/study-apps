// AWS Certified Cloud Practitioner（CLF-C02）の試験の情報。
// 出典：AWS 公式の試験ガイド（v1.3、2026-10-29）。タスク名はガイドの日本語のまま。
const EXAM_AWS_CLF = {
  "id": "aws-clf",
  "name": "AWS Certified Cloud Practitioner（CLF-C02）",
  "minutes": 90, "total": 65, "scored": 50, "pass": 700,
  "guideUrl": "https://docs.aws.amazon.com/ja_jp/aws-certification/latest/cloud-practitioner-02/cloud-practitioner-02.html",
  "checked": "2026-12-02",
  "domains": [
    { "n": 1, "name": "クラウドのコンセプト", "weight": 24, "tasks": [
      { "id": "1.1", "name": "AWS クラウドの利点を定義する" },
      { "id": "1.2", "name": "AWS クラウドの設計原則を特定する" },
      { "id": "1.3", "name": "AWS クラウドへの移行の利点と戦略を理解する" },
      { "id": "1.4", "name": "クラウドエコノミクスのコンセプトを理解する" } ] },
    { "n": 2, "name": "セキュリティとコンプライアンス", "weight": 30, "tasks": [
      { "id": "2.1", "name": "AWS の責任共有モデルを理解する" },
      { "id": "2.2", "name": "AWS クラウドのセキュリティ、ガバナンス、コンプライアンスのコンセプトを理解する" },
      { "id": "2.3", "name": "AWS アクセス管理機能を特定する" },
      { "id": "2.4", "name": "セキュリティのためのコンポーネントとリソースを特定する" } ] },
    { "n": 3, "name": "クラウドテクノロジーとサービス", "weight": 34, "tasks": [
      { "id": "3.1", "name": "AWS クラウドでのデプロイと運用の方法を定義する" },
      { "id": "3.2", "name": "AWS のグローバルインフラストラクチャを定義する" },
      { "id": "3.3", "name": "AWS のコンピューティングサービスを特定する" },
      { "id": "3.4", "name": "AWS データベースサービスを特定する" },
      { "id": "3.5", "name": "AWS のネットワークサービスを特定する" },
      { "id": "3.6", "name": "AWS ストレージサービスを特定する" },
      { "id": "3.7", "name": "AWS の人工知能および機械学習 (AI/ML) サービスと分析サービスを特定する" },
      { "id": "3.8", "name": "試験対象内のその他の AWS のサービスカテゴリを特定する" } ] },
    { "n": 4, "name": "請求、料金、サポート", "weight": 12, "tasks": [
      { "id": "4.1", "name": "AWS 料金モデルを比較する" },
      { "id": "4.2", "name": "請求、予算、コスト管理のためのリソースを理解する" },
      { "id": "4.3", "name": "AWS の技術リソースと AWS サポートオプションを特定する" } ] }
  ]
};

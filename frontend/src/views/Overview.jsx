export default function Overview({ store }) {
  return <div className="text-gray-400">Overview — {store.sessions.length} sessions</div>
}

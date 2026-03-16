interface AlertBoxProps {
  type: 'error' | 'success'
  message: string
}

export default function AlertBox({ type, message }: AlertBoxProps) {
  const styles =
    type === 'error'
      ? 'bg-red-50 border border-red-200 text-red-700'
      : 'bg-green-50 border border-green-200 text-green-800'
  return (
    <div className={`${styles} rounded-lg p-3 text-sm mb-4`}>
      {message}
    </div>
  )
}

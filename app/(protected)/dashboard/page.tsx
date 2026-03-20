import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import type { Test } from '@/types/database'
import DeleteTestButton from './DeleteTestButton'

function CreatedTestCard({ test }: { test: Test }) {
  return (
    <li className="bg-white rounded-xl border border-gray-200 p-4 mb-3 flex items-center justify-between">
      <div>
        <p className="font-medium text-gray-900">{test.title}</p>
        <p className="text-sm text-gray-500 mt-0.5">
          {test.time_limit_minutes} min &middot;{' '}
          {new Date(test.created_at).toLocaleDateString()}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <span
          className={
            test.is_published
              ? 'text-xs font-medium px-2.5 py-1 rounded-full bg-green-100 text-green-700'
              : 'text-xs font-medium px-2.5 py-1 rounded-full bg-gray-100 text-gray-600'
          }
        >
          {test.is_published ? 'Published' : 'Draft'}
        </span>
        {test.is_published && (
          <Link
            href={`/take-test/${test.id}`}
            className="text-sm bg-blue-600 text-white px-3 py-1.5 rounded-lg hover:bg-blue-700 transition-colors"
          >
            Take Test
          </Link>
        )}
        <DeleteTestButton testId={test.id} />
      </div>
    </li>
  )
}

function AvailableTestCard({ test }: { test: Test }) {
  return (
    <li className="bg-white rounded-xl border border-gray-200 p-4 mb-3 flex items-center justify-between">
      <div>
        <p className="font-medium text-gray-900">{test.title}</p>
        <p className="text-sm text-gray-500 mt-0.5">{test.time_limit_minutes} min</p>
      </div>
      <Link
        href={`/take-test/${test.id}`}
        className="text-sm bg-blue-600 text-white px-3 py-1.5 rounded-lg hover:bg-blue-700 transition-colors"
      >
        Take Test
      </Link>
    </li>
  )
}

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [{ data: myTests }, { data: availableTests }] = await Promise.all([
    supabase
      .from('tests')
      .select('*')
      .eq('created_by', user.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('tests')
      .select('*')
      .eq('is_published', true)
      .neq('created_by', user.id)
      .order('created_at', { ascending: false }),
  ])

  return (
    <>
      <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-6">
        <section>
          <h2 className="text-lg font-semibold text-gray-800 mb-3">My Created Tests</h2>
          {myTests && myTests.length > 0 ? (
            <ul>
              {myTests.map((test) => (
                <CreatedTestCard key={test.id} test={test} />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-gray-500">You haven&apos;t created any tests yet.</p>
          )}
        </section>

        <section>
          <h2 className="text-lg font-semibold text-gray-800 mb-3">Available Tests</h2>
          {availableTests && availableTests.length > 0 ? (
            <ul>
              {availableTests.map((test) => (
                <AvailableTestCard key={test.id} test={test} />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-gray-500">No tests available to take right now.</p>
          )}
        </section>
      </div>
    </>
  )
}

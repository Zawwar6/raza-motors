
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import DataTable from '../../../components/common/DataTable.jsx';
import { ConfigField } from '../../../components/common/FormField.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import { useFetch } from '../../../hooks/useFetch.js';
import { get, post, errorMessage } from '../../../lib/api.js';
import { fmtDate } from '../../../utils/format.jsx';

const schema = z.object({
  fullName: z.string().trim().min(1, 'Required'),
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(8, 'At least 8 characters'),
  role: z.enum(['admin', 'operator']),
  workspace: z.enum(['shop', 'godown']),
});

const defaultValues = {
  role: 'operator',
  workspace: 'godown',
};

const fields = [
  { name: 'fullName', label: 'Full name' },
  { name: 'email', label: 'Email', type: 'email' },
  { name: 'password', label: 'Temporary password', type: 'password' },
  {
    name: 'role',
    label: 'Role',
    type: 'select',
    placeholderOption: false,
    options: [
      { value: 'operator', label: 'Operator' },
      { value: 'admin', label: 'Administrator' },
    ],
  },
  {
    name: 'workspace',
    label: 'Workspace',
    type: 'select',
    placeholderOption: false,
    options: [
      { value: 'shop', label: 'Shop' },
      { value: 'godown', label: 'Godown' },
    ],
  },
];

export default function UsersSettings() {
  const users = useFetch(() => get('/auth/users'), []);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues,
  });

  const add = async (v) => {
    try {
      await post('/auth/users', v);
      toast.success('User created');
      reset(defaultValues);
      users.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div className="grid lg:grid-cols-2 gap-5 items-start">
      <div className="card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-line">
          <h3 className="font-semibold">Users</h3>
        </div>

        <DataTable
          rows={users.data || []}
          loading={users.loading}
          columns={[
            {
              key: 'full_name',
              header: 'Name',
              render: (r) => <b>{r.full_name}</b>,
            },
            {
              key: 'role',
              header: 'Role',
              render: (r) => (
                <span className="capitalize">{r.role}</span>
              ),
            },
            {
              key: 'workspace',
              header: 'Workspace',
              render: (r) => (
                <span className="capitalize">{r.workspace || 'Unassigned'}</span>
              ),
            },
            {
              key: 'is_active',
              header: 'Status',
              render: (r) => (
                <StatusBadge status={r.is_active ? 'active' : 'inactive'} />
              ),
            },
            {
              key: 'created_at',
              header: 'Added',
              render: (r) => fmtDate(r.created_at),
            },
          ]}
        />
      </div>

      <form
        onSubmit={handleSubmit(add)}
        className="card card-pad"
        noValidate
      >
        <h3 className="font-semibold mb-4">Add a user</h3>

        <div className="grid gap-4">
          {fields.map((f) => (
            <ConfigField
              key={f.name}
              field={f}
              register={register}
              errors={errors}
            />
          ))}
        </div>

        <button className="btn-primary mt-4" disabled={isSubmitting}>
          {isSubmitting ? 'Creating...' : 'Create user'}
        </button>
      </form>
    </div>
  );
}

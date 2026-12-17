import { useEffect, useState, type FormEvent } from 'react'
import { Modal, ModalFooter, ModalHeader } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Alert } from '../../components/ui/Alert'
import { orgConfigService } from '../../services/orgConfigService'
import type { OrgUser } from '../../types/config'

export interface ResetOrgUserPasswordModalProps {
  isOpen: boolean
  organizationId: number
  organizationName: string
  onClose: () => void
  onSuccess?: () => void
}

export function ResetOrgUserPasswordModal({
  isOpen,
  organizationId,
  organizationName,
  onClose,
  onSuccess,
}: ResetOrgUserPasswordModalProps) {
  const [users, setUsers] = useState<OrgUser[]>([])
  const [userId, setUserId] = useState('')
  const [password, setPassword] = useState('')
  const [loadingUsers, setLoadingUsers] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    let mounted = true
    const timer = window.setTimeout(() => {
      if (!mounted) return
      setUserId('')
      setPassword('')
      setError(null)
      setLoadingUsers(true)
      orgConfigService
        .getOrgUsers(organizationId)
        .then((data) => {
          if (!mounted) return
          setUsers(data)
          if (data.length === 1) setUserId(String(data[0].id))
        })
        .catch((err: unknown) => {
          if (!mounted) return
          setError(err instanceof Error ? err.message : 'Failed to load users.')
          setUsers([])
        })
        .finally(() => {
          if (mounted) setLoadingUsers(false)
        })
    }, 0)
    return () => {
      mounted = false
      window.clearTimeout(timer)
    }
  }, [isOpen, organizationId])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const selected = users.find((u) => String(u.id) === userId)
    if (!selected) {
      setError('Select a user.')
      return
    }
    if (password.trim().length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      await orgConfigService.updateOrgUser(
        selected.id,
        {
          fullName: selected.fullName,
          email: selected.email,
          password: password.trim(),
          role: selected.role,
          orgRoleId: selected.orgRoleId ?? null,
          active: selected.active,
        },
        organizationId
      )
      onSuccess?.()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update password.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <ModalHeader
          title="Reset password"
          subtitle={organizationName}
          onClose={onClose}
          disabled={saving}
        />

        {error && <Alert variant="destructive">{error}</Alert>}

        <Select
          label="User *"
          value={userId}
          onChange={setUserId}
          placeholder={loadingUsers ? 'Loading users…' : 'Select user'}
          disabled={loadingUsers || saving || users.length === 0}
          options={users.map((u) => ({
            value: u.id,
            label: u.fullName,
            meta: u.email,
          }))}
        />

        <Input
          id="newPassword"
          label="New password *"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={saving}
        />

        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={saving}
            disabled={loadingUsers || users.length === 0}
          >
            Update password
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}

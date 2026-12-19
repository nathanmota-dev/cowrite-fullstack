import { type TUserDetailResponse, VUserNameSchema } from '@cowrite/contracts'
import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { FUseUpdateUser } from './user-queries'
import { FUserErrorMessage } from './users-error'

const VNameFormSchema = z.object({ name: VUserNameSchema })

type TNameForm = z.infer<typeof VNameFormSchema>

export function UserNameForm({ user }: { user: TUserDetailResponse }) {
  const { t } = useTranslation()
  const updateUser = FUseUpdateUser(user.id)
  const form = useForm<TNameForm>({
    resolver: zodResolver(VNameFormSchema),
    defaultValues: { name: user.name },
  })

  useEffect(() => {
    form.reset({ name: user.name })
  }, [user.name, form])

  async function onSubmit(VValues: TNameForm) {
    try {
      const VUpdated = await updateUser.mutateAsync(VValues)
      form.reset({ name: VUpdated.name })
      toast.success(t('name_saved'))
    } catch (VError) {
      toast.error(FUserErrorMessage(VError))
    }
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <Controller
        name="name"
        control={form.control}
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor="user-name">{t('name')}</FieldLabel>
            <div className="flex gap-2">
              <Input
                {...field}
                id="user-name"
                autoComplete="off"
                placeholder={t('unnamed')}
                aria-invalid={fieldState.invalid}
                className="h-9"
              />
              <Button
                type="submit"
                className="h-9"
                disabled={!form.formState.isDirty || form.formState.isSubmitting}
              >
                {form.formState.isSubmitting && <Spinner />}
                {t('save')}
              </Button>
            </div>
            <FieldError errors={[fieldState.error]} />
          </Field>
        )}
      />
    </form>
  )
}

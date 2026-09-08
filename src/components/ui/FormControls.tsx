import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'

interface FieldFrameProps {
  label: string
  htmlFor: string
  helperText?: string
  errorText?: string
  children: ReactNode
}

function FieldFrame({ label, htmlFor, helperText, errorText, children }: FieldFrameProps) {
  return (
    <div className="ui-field-group">
      <label className="ui-label" htmlFor={htmlFor}>{label}</label>
      {children}
      {errorText ? <p className="ui-helper" role="alert">{errorText}</p> : helperText ? <p className="ui-helper">{helperText}</p> : null}
    </div>
  )
}

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string
  label: string
  helperText?: string
  errorText?: string
}

export function TextField({ id, label, helperText, errorText, className = '', ...props }: TextFieldProps) {
  return (
    <FieldFrame label={label} htmlFor={id} helperText={helperText} errorText={errorText}>
      <input {...props} id={id} className={`ui-field ${className}`.trim()} aria-invalid={errorText ? true : undefined} />
    </FieldFrame>
  )
}

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  id: string
  label: string
  helperText?: string
  errorText?: string
  children: ReactNode
}

export function SelectField({ id, label, helperText, errorText, className = '', children, ...props }: SelectFieldProps) {
  return (
    <FieldFrame label={label} htmlFor={id} helperText={helperText} errorText={errorText}>
      <select {...props} id={id} className={`ui-select ${className}`.trim()} aria-invalid={errorText ? true : undefined}>{children}</select>
    </FieldFrame>
  )
}

interface ChoiceProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  children: ReactNode
}

export function Checkbox({ className = '', children, ...props }: ChoiceProps) {
  return <label className={`ui-checkbox ${className}`.trim()}><input {...props} type="checkbox" />{children}</label>
}

export function Radio({ className = '', children, ...props }: ChoiceProps) {
  return <label className={`ui-radio ${className}`.trim()}><input {...props} type="radio" />{children}</label>
}

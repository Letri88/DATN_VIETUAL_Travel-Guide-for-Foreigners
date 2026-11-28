import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { AlertTriangle, Trash2, CheckCircle2, Info, HelpCircle, X } from 'lucide-react';

const DialogContext = createContext(null);

const VARIANT_CONFIG = {
  danger: {
    iconBg: '#fef2f2',
    iconBorder: '#fecaca',
    iconColor: '#dc2626',
    btnBg: '#dc2626',
    btnHover: '#b91c1c',
    Icon: Trash2,
  },
  warning: {
    iconBg: '#fffbeb',
    iconBorder: '#fde68a',
    iconColor: '#d97706',
    btnBg: '#d97706',
    btnHover: '#b45309',
    Icon: AlertTriangle,
  },
  success: {
    iconBg: '#ecfdf5',
    iconBorder: '#a7f3d0',
    iconColor: '#059669',
    btnBg: '#059669',
    btnHover: '#047857',
    Icon: CheckCircle2,
  },
  primary: {
    iconBg: '#eff6ff',
    iconBorder: '#bfdbfe',
    iconColor: '#2563eb',
    btnBg: '#2563eb',
    btnHover: '#1d4ed8',
    Icon: HelpCircle,
  },
  info: {
    iconBg: '#f0f9ff',
    iconBorder: '#bae6fd',
    iconColor: '#0284c7',
    btnBg: '#0284c7',
    btnHover: '#0369a1',
    Icon: Info,
  },
};

export function DialogProvider({ children }) {
  const [dialogState, setDialogState] = useState(null);
  const [inputValue, setInputValue] = useState('');
  const [validationError, setValidationError] = useState('');
  const resolverRef = useRef(null);
  const inputRef = useRef(null);

  const openDialog = useCallback((mode, options = {}) => {
    return new Promise((resolve) => {
      resolverRef.current = resolve;
      setInputValue(options.defaultValue ?? '');
      setValidationError('');
      setDialogState({
        mode,
        title: options.title || (mode === 'alert' ? 'Thông báo' : 'Xác nhận thao tác'),
        message: options.message || '',
        variant: options.variant || (mode === 'alert' ? 'warning' : 'primary'),
        confirmText: options.confirmText || (mode === 'alert' ? 'Đã hiểu' : 'Xác nhận'),
        cancelText: options.cancelText || 'Hủy bỏ',
        placeholder: options.placeholder || '',
        label: options.label || '',
        inputType: options.inputType || 'text',
        multiline: Boolean(options.multiline),
        required: options.required !== undefined ? options.required : mode === 'prompt',
        minLength: options.minLength || 0,
      });
    });
  }, []);

  const closeWithResult = useCallback((result) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setDialogState(null);
    setValidationError('');
    if (resolve) resolve(result);
  }, []);

  const handleConfirm = useCallback(() => {
    if (!dialogState) return;
    if (dialogState.mode === 'prompt') {
      const trimmed = inputValue.trim();
      if (dialogState.required && !trimmed) {
        setValidationError('Vui lòng nhập thông tin trước khi tiếp tục.');
        return;
      }
      if (dialogState.minLength > 0 && trimmed.length < dialogState.minLength) {
        setValidationError(`Vui lòng nhập tối thiểu ${dialogState.minLength} ký tự.`);
        return;
      }
      closeWithResult(trimmed);
      return;
    }
    closeWithResult(true);
  }, [dialogState, inputValue, closeWithResult]);

  const handleCancel = useCallback(() => {
    if (!dialogState) return;
    closeWithResult(dialogState.mode === 'prompt' ? null : false);
  }, [dialogState, closeWithResult]);

  useEffect(() => {
    if (!dialogState) return;
    if (dialogState.mode === 'prompt') {
      setTimeout(() => inputRef.current?.focus(), 40);
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleCancel();
      } else if (e.key === 'Enter' && !dialogState.multiline) {
        e.preventDefault();
        handleConfirm();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dialogState, handleCancel, handleConfirm]);

  const confirm = useCallback((options) => {
    if (typeof options === 'string') {
      return openDialog('confirm', { message: options });
    }
    return openDialog('confirm', options);
  }, [openDialog]);

  const prompt = useCallback((options) => {
    if (typeof options === 'string') {
      return openDialog('prompt', { message: options });
    }
    return openDialog('prompt', options);
  }, [openDialog]);

  const alert = useCallback((options) => {
    if (typeof options === 'string') {
      return openDialog('alert', { message: options });
    }
    return openDialog('alert', options);
  }, [openDialog]);

  const cfg = dialogState ? (VARIANT_CONFIG[dialogState.variant] || VARIANT_CONFIG.primary) : null;
  const IconComp = cfg?.Icon;

  return (
    <DialogContext.Provider value={{ confirm, prompt, alert }}>
      {children}

      {dialogState && (
        <div
          onClick={handleCancel}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            backgroundColor: 'rgba(15, 23, 42, 0.52)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            animation: 'fadeIn 0.15s ease-out',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            style={{
              width: '100%',
              maxWidth: '460px',
              backgroundColor: '#ffffff',
              borderRadius: '18px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.28)',
              overflow: 'hidden',
              fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
            }}
          >
            {/* Header & Nội dung */}
            <div style={{ padding: '22px 24px 18px' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px' }}>
                <div
                  style={{
                    width: '44px',
                    height: '44px',
                    borderRadius: '12px',
                    backgroundColor: cfg.iconBg,
                    border: `1px solid ${cfg.iconBorder}`,
                    color: cfg.iconColor,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <IconComp size={22} />
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <h3
                      style={{
                        margin: 0,
                        fontSize: '17px',
                        fontWeight: 800,
                        color: '#0f172a',
                        lineHeight: 1.35,
                      }}
                    >
                      {dialogState.title}
                    </h3>
                    <button
                      type="button"
                      onClick={handleCancel}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: '#94a3b8',
                        cursor: 'pointer',
                        padding: '4px',
                        borderRadius: '6px',
                        display: 'flex',
                      }}
                    >
                      <X size={18} />
                    </button>
                  </div>

                  {dialogState.message && (
                    <p
                      style={{
                        margin: '8px 0 0',
                        fontSize: '14px',
                        color: '#475569',
                        lineHeight: 1.55,
                        whiteSpace: 'pre-line',
                      }}
                    >
                      {dialogState.message}
                    </p>
                  )}
                </div>
              </div>

              {dialogState.mode === 'prompt' && (
                <div style={{ marginTop: '16px' }}>
                  {dialogState.label && (
                    <label
                      style={{
                        display: 'block',
                        fontSize: '12.5px',
                        fontWeight: 700,
                        color: '#334155',
                        marginBottom: '6px',
                      }}
                    >
                      {dialogState.label}
                    </label>
                  )}

                  {dialogState.multiline ? (
                    <textarea
                      ref={inputRef}
                      rows={3}
                      value={inputValue}
                      onChange={(e) => {
                        setInputValue(e.target.value);
                        if (validationError) setValidationError('');
                      }}
                      placeholder={dialogState.placeholder}
                      style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        border: `1.5px solid ${validationError ? '#ef4444' : '#cbd5e1'}`,
                        fontSize: '14px',
                        color: '#0f172a',
                        outline: 'none',
                        resize: 'vertical',
                        fontFamily: 'inherit',
                      }}
                    />
                  ) : (
                    <input
                      ref={inputRef}
                      type={dialogState.inputType}
                      value={inputValue}
                      onChange={(e) => {
                        setInputValue(e.target.value);
                        if (validationError) setValidationError('');
                      }}
                      placeholder={dialogState.placeholder}
                      style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        border: `1.5px solid ${validationError ? '#ef4444' : '#cbd5e1'}`,
                        fontSize: '14px',
                        color: '#0f172a',
                        outline: 'none',
                      }}
                    />
                  )}

                  {validationError && (
                    <div
                      style={{
                        marginTop: '6px',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        color: '#dc2626',
                      }}
                    >
                      {validationError}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer Action Buttons */}
            <div
              style={{
                padding: '14px 24px',
                backgroundColor: '#f8fafc',
                borderTop: '1px solid #e2e8f0',
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '10px',
              }}
            >
              {dialogState.mode !== 'alert' && (
                <button
                  type="button"
                  onClick={handleCancel}
                  style={{
                    padding: '9px 18px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#334155',
                    fontSize: '13.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {dialogState.cancelText}
                </button>
              )}

              <button
                type="button"
                onClick={handleConfirm}
                style={{
                  padding: '9px 20px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: cfg.btnBg,
                  color: '#ffffff',
                  fontSize: '13.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: '0 4px 10px rgba(15, 23, 42, 0.12)',
                }}
              >
                {dialogState.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}
    </DialogContext.Provider>
  );
}

export function useDialog() {
  const ctx = useContext(DialogContext);
  if (!ctx) {
    throw new Error('useDialog must be used within a DialogProvider');
  }
  return ctx;
}

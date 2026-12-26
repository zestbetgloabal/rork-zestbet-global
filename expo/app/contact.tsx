import React, { useState } from 'react';
import { Text, StyleSheet, ScrollView, TextInput, TextInputProps, View, KeyboardAvoidingView, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import colors from '@/constants/colors';
import Button from '@/components/Button';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useUserStore } from '@/store/userStore';
import { showAlert } from '@/utils/alert';

function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        {...props}
        style={[styles.input, props.multiline && styles.multiline]}
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={label}
      />
    </View>
  );
}

export default function ContactScreen() {
  const router = useRouter();
  const [name, setName] = useState(useUserStore.getState().user?.username ?? '');
  const [email, setEmail] = useState(useAuthStore.getState().email ?? '');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const send = async () => {
    const data = { name: name.trim(), email: email.trim(), subject: subject.trim(), message: message.trim() };
    if (!data.name || !data.email || !data.subject || !data.message) {
      showAlert('Bitte alles ausfüllen', 'Name, E-Mail, Betreff und Nachricht werden benötigt.');
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email)) {
      showAlert('E-Mail prüfen', 'Bitte gib eine gültige E-Mail-Adresse ein.');
      return;
    }
    setSending(true);
    const { error } = await supabase.from('contact_messages').insert(data);
    setSending(false);
    if (error) {
      console.warn('contact failed:', error.message);
      showAlert('Nicht gesendet', error.message.includes('Zu viele')
        ? 'Du hast gerade mehrere Nachrichten gesendet. Bitte versuche es in einer Stunde erneut.'
        : 'Bitte versuche es erneut oder schreibe an zestbetglobal@gmail.com.');
      return;
    }
    showAlert('Nachricht gesendet', 'Danke! Wir melden uns per E-Mail.', [{ text: 'OK', onPress: () => router.back() }]);
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={100}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Field label="Name" value={name} onChangeText={setName} maxLength={100} autoComplete="name" />
        <Field label="E-Mail" value={email} onChangeText={setEmail} maxLength={200} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
        <Field label="Betreff" value={subject} onChangeText={setSubject} maxLength={150} />
        <Field label="Nachricht" value={message} onChangeText={setMessage} maxLength={4000} multiline />
        <Button title="Nachricht senden" onPress={send} loading={sending} size="large" testID="contact-send" />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 48 },
  field: { marginBottom: 14, gap: 6 },
  label: { color: colors.textSecondary, fontSize: 13, fontWeight: '700' },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 14, color: colors.text, fontSize: 15 },
  multiline: { minHeight: 140, textAlignVertical: 'top' },
});

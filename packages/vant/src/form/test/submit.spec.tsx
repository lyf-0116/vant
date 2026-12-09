import { nextTick, ref } from 'vue';
import { mount, later } from '../../../test';
import { Form, FormInstance } from '..';
import { Field, FieldRule } from '../../field';

function makeRules(
  name: string,
  calls: string[],
  remote = false,
  remotePass = true,
): FieldRule[] {
  const rules: FieldRule[] = [{ required: true, message: `${name} required` }];

  if (remote) {
    rules.push({
      validator: async (value) => {
        calls.push(`${name}:${value}`);
        await later(100);
        return remotePass;
      },
      message: `${name} duplicated`,
    });
  }

  return rules;
}

test('should collect all errors and call async validators once on submit', async () => {
  const calls: string[] = [];
  const formRef = ref<FormInstance>();
  const onFailed = rs.fn();
  const wrapper = mount({
    render() {
      return (
        <Form ref={formRef} validateFirst onFailed={onFailed}>
          <Field
            name="A"
            modelValue="taken"
            rules={makeRules('A', calls, true, false)}
          />
          <Field
            name="B"
            modelValue="taken"
            rules={makeRules('B', calls, true, false)}
          />
          <Field name="C" modelValue="" rules={makeRules('C', calls)} />
          <Field name="D" modelValue="" rules={makeRules('D', calls)} />
          <Field name="E" modelValue="" rules={makeRules('E', calls)} />
        </Form>
      );
    },
  });

  const started = Date.now();
  await wrapper.find('form').trigger('submit');
  await later(150);

  expect(Date.now() - started).toBeLessThan(400);
  expect(calls).toEqual(['A:taken', 'B:taken']);
  expect(onFailed).toHaveBeenCalledWith({
    errors: [
      { name: 'A', message: 'A duplicated' },
      { name: 'B', message: 'B duplicated' },
      { name: 'C', message: 'C required' },
      { name: 'D', message: 'D required' },
      { name: 'E', message: 'E required' },
    ],
    values: { A: 'taken', B: 'taken', C: '', D: '', E: '' },
  });

  expect(wrapper.findAll('.van-field__error-message')).toHaveLength(5);
});

test('should clear stale errors before validating on submit', async () => {
  const value = ref('');
  const wrapper = mount({
    render() {
      return (
        <Form validateFirst>
          <Field
            v-model={value.value}
            name="A"
            rules={[{ required: true, message: 'A required' }]}
          />
          <Field
            v-model={value.value}
            name="B"
            rules={[{ required: true, message: 'B required' }]}
          />
        </Form>
      );
    },
  });

  await wrapper.find('input').trigger('blur');
  await later();
  expect(wrapper.findAll('.van-field__error-message')).toHaveLength(1);

  value.value = 'foo';
  await nextTick();
  expect(wrapper.findAll('.van-field__error-message')).toHaveLength(0);

  await wrapper.find('form').trigger('submit');
  expect(wrapper.findAll('.van-field__error-message')).toHaveLength(0);
});

test('should ignore stale async validation results', async () => {
  const value = ref('taken');
  const wrapper = mount({
    render() {
      return (
        <Form>
          <Field
            v-model={value.value}
            name="A"
            rules={[
              {
                validator: async () => {
                  await later(100);
                  return false;
                },
                message: 'A duplicated',
              },
            ]}
          />
        </Form>
      );
    },
  });

  await wrapper.find('input').trigger('blur');
  value.value = 'available';
  await nextTick();
  await later(150);

  expect(wrapper.find('.van-field__error-message').exists()).toBeFalsy();
});

test('should reuse in-flight async validation when submitting', async () => {
  const calls: string[] = [];
  const wrapper = mount({
    render() {
      return (
        <Form>
          <Field
            name="A"
            modelValue="taken"
            rules={makeRules('A', calls, true, false)}
          />
          <Field
            name="B"
            modelValue="taken"
            rules={makeRules('B', calls, true, false)}
          />
          <Field name="C" modelValue="foo" rules={makeRules('C', calls)} />
          <Field name="D" modelValue="foo" rules={makeRules('D', calls)} />
        </Form>
      );
    },
  });

  await wrapper.find('input').trigger('blur');
  await wrapper.find('form').trigger('submit');
  await later(150);

  expect(calls).toEqual(['A:taken', 'B:taken']);
});

test('should reuse completed async validation when submitting', async () => {
  const calls: string[] = [];
  const wrapper = mount({
    render() {
      return (
        <Form>
          <Field
            name="A"
            modelValue="taken"
            rules={makeRules('A', calls, true, false)}
          />
          <Field
            name="B"
            modelValue="taken"
            rules={makeRules('B', calls, true, false)}
          />
          <Field name="C" modelValue="foo" rules={makeRules('C', calls)} />
          <Field name="D" modelValue="foo" rules={makeRules('D', calls)} />
        </Form>
      );
    },
  });

  await wrapper.find('input').trigger('blur');
  await later(150);
  expect(calls).toEqual(['A:taken']);

  await wrapper.find('form').trigger('submit');
  await later(150);

  expect(calls).toEqual(['A:taken', 'B:taken']);
});

test('should run one async validation for each of multiple submissions', async () => {
  const calls: string[] = [];
  const formRef = ref<FormInstance>();
  mount({
    render() {
      return (
        <Form ref={formRef}>
          <Field
            name="A"
            modelValue="taken"
            rules={makeRules('A', calls, true, false)}
          />
          <Field
            name="B"
            modelValue="taken"
            rules={makeRules('B', calls, true, false)}
          />
        </Form>
      );
    },
  });

  formRef.value?.submit();
  formRef.value?.submit();
  await later(150);

  expect(calls).toEqual(['A:taken', 'B:taken', 'A:taken', 'B:taken']);
});

import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Store } from '@ngxs/store';
import { throwError } from 'rxjs';
import { AuthSignupComponent } from './auth-signup.component';
import { configureSmokeTest } from '../../../testing/component-smoke';

describe('AuthSignupComponent', () => {
  let fixture: ComponentFixture<AuthSignupComponent>;

  beforeEach(async () => {
    await configureSmokeTest(AuthSignupComponent, { standalone: true });
    fixture = TestBed.createComponent(AuthSignupComponent);
  });

  it('should create', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('inscrit avec Google selon le type de compte choisi', () => {
    const component = fixture.componentInstance;
    component.ngOnInit();
    component.formGroup.patchValue({ profileType: 'AGENT' });
    const dispatch = jest.spyOn(TestBed.inject(Store), 'dispatch')
      .mockReturnValue(throwError(() => new HttpErrorResponse({ status: 400, error: { code: 'GOOGLE_TOKEN_INVALID' } })));
    component.signupWithGoogle('jeton');
    expect(dispatch.mock.calls[0][0]).toMatchObject({ token: 'jeton', signup: { userType: 'AGENT', plan: 'free' } });
    expect(component.error).toContain('AUTH.GOOGLE_REFUSED');
    expect(component.waittingResponse).toBe(false);
  });
});
